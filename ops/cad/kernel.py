#!/usr/bin/env python3
"""Dockflow CAD kernel worker: OpenCascade (OCCT via OCP) over JSON lines.

Protocol: one JSON request per stdin line {id, op, ...}, one JSON response
per stdout line {id, ok, result|error}. Ops: health, recompute,
exportStep, importStep. Units are millimetres throughout.
"""
import base64
import json
import math
import os
import sys
import tempfile

from OCP.BRep import BRep_Tool
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut, BRepAlgoAPI_Fuse
from OCP.BRepBuilderAPI import (
    BRepBuilderAPI_MakeEdge,
    BRepBuilderAPI_MakeFace,
    BRepBuilderAPI_MakeWire,
)
from OCP.BRepGProp import BRepGProp
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.GC import GC_MakeArcOfCircle
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_ReturnStatus
from OCP.Interface import Interface_Static
from OCP.STEPControl import (
    STEPControl_AsIs,
    STEPControl_Reader,
    STEPControl_Writer,
)
from OCP.TopAbs import TopAbs_EDGE, TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.gp import gp_Ax2, gp_Circ, gp_Dir, gp_Pln, gp_Pnt, gp_Vec


def pnt(x, y, z=0.0):
    return gp_Pnt(float(x), float(y), float(z))


def sketch_faces(entities):
    """Closed profile faces from sketch entities (line/arc chains + circles)."""
    faces = []
    wire_builder = BRepBuilderAPI_MakeWire()
    has_wire = False
    for e in entities:
        kind = e.get("type")
        if kind == "line":
            edge = BRepBuilderAPI_MakeEdge(pnt(e["x1"], e["y1"]), pnt(e["x2"], e["y2"])).Edge()
            wire_builder.Add(edge)
            has_wire = True
        elif kind == "arc":
            arc = GC_MakeArcOfCircle(
                pnt(e["x1"], e["y1"]), pnt(e["xm"], e["ym"]), pnt(e["x2"], e["y2"])
            ).Value()
            wire_builder.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
            has_wire = True
        elif kind == "circle":
            axis = gp_Ax2(pnt(e["cx"], e["cy"]), gp_Dir(0, 0, 1))
            circ = gp_Circ(axis, float(e["r"]))
            wire = BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(circ).Edge()).Wire()
            faces.append(BRepBuilderAPI_MakeFace(gp_Pln(pnt(0, 0), gp_Dir(0, 0, 1)), wire).Face())
        else:
            raise ValueError(f"unknown sketch entity type: {kind}")
    if has_wire:
        wire = wire_builder.Wire()
        if not wire.Closed():
            raise ValueError("sketch profile is not closed")
        faces.append(BRepBuilderAPI_MakeFace(gp_Pln(pnt(0, 0), gp_Dir(0, 0, 1)), wire).Face())
    if not faces:
        raise ValueError("sketch has no closed profile")
    return faces


def extrude_shape(design):
    sketches = {f["id"]: f for f in design.get("features", []) if f.get("kind") == "sketch"}
    shape = None
    states = []
    for feature in design.get("features", []):
        if feature.get("kind") != "extrude" or feature.get("suppressed"):
            continue
        sketch = sketches.get(feature.get("sketchId"))
        if sketch is None:
            raise ValueError(f"extrude {feature.get('name')} references a missing sketch")
        depth = float(feature.get("depth", 10))
        if depth == 0:
            raise ValueError("extrude depth must be non-zero")
        solids = [
            BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, depth)).Shape()
            for face in sketch_faces(sketch.get("entities", []))
        ]
        body = solids[0]
        for extra in solids[1:]:
            body = BRepAlgoAPI_Fuse(body, extra).Shape()
        op = feature.get("operation", "join")
        if shape is None or op == "new":
            shape = body
        elif op == "cut":
            shape = BRepAlgoAPI_Cut(shape, body).Shape()
        else:
            shape = BRepAlgoAPI_Fuse(shape, body).Shape()
        states.append({"featureId": feature["id"], "status": "ok"})
    if shape is None:
        raise ValueError("design has no extrude feature")
    return shape, states


def tessellate(shape, deflection=0.2):
    BRepMesh_IncrementalMesh(shape, deflection, False, 0.5, True)
    positions, indices = [], []
    explorer = TopExp_Explorer(shape, TopAbs_FACE)
    while explorer.More():
        face = TopoDS.Face(explorer.Current())
        loc = face.Location()
        tri = BRep_Tool.Triangulation_s(face, loc)
        if tri is not None:
            base = len(positions) // 3
            transform = loc.Transformation()
            for i in range(1, tri.NbNodes() + 1):
                node = tri.Node(i).Transformed(transform)
                positions.extend([node.X(), node.Y(), node.Z()])
            reversed_face = face.Orientation() == TopAbs_REVERSED
            for i in range(1, tri.NbTriangles() + 1):
                a, b, c = tri.Triangle(i).Get()
                if reversed_face:
                    a, b = b, a
                indices.extend([base + a - 1, base + b - 1, base + c - 1])
        explorer.Next()
    return positions, indices


def mass_properties(shape):
    volume_props = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, volume_props)
    area_props = GProp_GProps()
    BRepGProp.SurfaceProperties_s(shape, area_props)
    centre = volume_props.CentreOfMass()
    box = Bnd_Box()
    BRepBndLib.Add_s(shape, box)
    xmin, ymin, zmin = box.GetXMin(), box.GetYMin(), box.GetZMin()
    xmax, ymax, zmax = box.GetXMax(), box.GetYMax(), box.GetZMax()
    return {
        "volume": volume_props.Mass(),
        "area": area_props.Mass(),
        "centroid": [centre.X(), centre.Y(), centre.Z()],
        "bbox": {"min": [xmin, ymin, zmin], "max": [xmax, ymax, zmax]},
    }


def shape_result(shape, states=None):
    positions, indices = tessellate(shape)
    return {
        "mesh": {"positions": positions, "indices": indices},
        "mass": mass_properties(shape),
        "featureStates": states or [],
    }


def export_step(shape):
    Interface_Static.SetCVal_s("write.step.schema", "AP214")
    Interface_Static.SetCVal_s("write.step.unit", "MM")
    writer = STEPControl_Writer()
    writer.Transfer(shape, STEPControl_AsIs)
    with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as tmp:
        path = tmp.name
    try:
        status = writer.Write(path)
        if status != IFSelect_ReturnStatus.IFSelect_RetDone:
            raise ValueError("STEP export failed in kernel")
        with open(path, "rb") as fh:
            return base64.b64encode(fh.read()).decode("ascii")
    finally:
        os.unlink(path)


def import_step(data_base64):
    raw = base64.b64decode(data_base64, validate=True)
    if len(raw) > 64 * 1024 * 1024:
        raise ValueError("STEP file exceeds 64 MB")
    with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as tmp:
        tmp.write(raw)
        path = tmp.name
    try:
        reader = STEPControl_Reader()
        if reader.ReadFile(path) != IFSelect_ReturnStatus.IFSelect_RetDone:
            raise ValueError("STEP import failed: unreadable file")
        reader.TransferRoots()
        shape = reader.OneShape()
        if shape is None or shape.IsNull():
            raise ValueError("STEP import produced no shape")
        return shape
    finally:
        os.unlink(path)


def handle(request):
    op = request.get("op")
    if op == "health":
        return {"kernel": "occt", "ok": True}
    if op == "recompute":
        shape, states = extrude_shape(request["design"])
        return shape_result(shape, states)
    if op == "exportStep":
        shape, _ = extrude_shape(request["design"])
        return {"dataBase64": export_step(shape), "mass": mass_properties(shape)}
    if op == "importStep":
        shape = import_step(request["dataBase64"])
        result = shape_result(shape)
        result["stepBase64"] = export_step(shape)
        return result
    raise ValueError(f"unknown op: {op}")


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        request_id = None
        try:
            request = json.loads(line)
            request_id = request.get("id")
            result = handle(request)
            sys.stdout.write(json.dumps({"id": request_id, "ok": True, "result": result}) + "\n")
        except Exception as error:  # kernel errors are feature states, not crashes
            sys.stdout.write(
                json.dumps({"id": request_id, "ok": False, "error": str(error)}) + "\n"
            )
        sys.stdout.flush()


if __name__ == "__main__":
    main()

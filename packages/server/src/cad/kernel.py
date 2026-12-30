#!/usr/bin/env python3
"""Dockflow CAD kernel worker: OpenCascade (OCCT via OCP) over JSON lines.

Protocol: one JSON request per stdin line {id, op, ...}, one JSON response
per stdout line {id, ok, result|error}. Ops: health, recompute, assembly,
exportStep, exportAssemblyStep, exportBodies, importStep, exportIges,
importIges. Units are mm. STEP export is XCAF (assembly structure,
names, colours) with AP203/AP214/AP242 schema selection (parity §1).

The design document is a feature program (.agents/requirements/fusion360-editor.md):
sketch, extrude, revolve, primitive, fillet, chamfer, shell, draft, hole,
mirror, pattern, scale, move, sweep, loft, coil, pipe, split,
construction plane/axis/point, surface extrude/revolve/loft, patch,
offset surface, reverse normal, stitch, unstitch, thicken, rib/web,
emboss/deboss onto a cylindrical face,
offset/replace/split face, sheet metal (flange, edge flange, hem,
contour flange, bend, punch, unfold). Features recompute in timeline order; a
failing feature after a body exists records an error state and the body
keeps its previous shape, so downstream features still recompute.
"""
import base64
import json
import math
import os
import sys
import tempfile

from OCP.BRep import BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Curve, BRepAdaptor_Surface
from OCP.BRepAlgoAPI import (
    BRepAlgoAPI_Common,
    BRepAlgoAPI_Cut,
    BRepAlgoAPI_Fuse,
    BRepAlgoAPI_Splitter,
)
from OCP.BRep import BRep_Builder
from OCP.BRepBuilderAPI import (
    BRepBuilderAPI_GTransform,
    BRepBuilderAPI_MakeEdge,
    BRepBuilderAPI_MakeFace,
    BRepBuilderAPI_MakeSolid,
    BRepBuilderAPI_MakeWire,
    BRepBuilderAPI_Sewing,
    BRepBuilderAPI_Transform,
)
from OCP.BRepFilletAPI import BRepFilletAPI_MakeChamfer, BRepFilletAPI_MakeFillet
from OCP.BRepGProp import BRepGProp
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepOffsetAPI import (
    BRepOffsetAPI_DraftAngle,
    BRepOffsetAPI_MakeOffsetShape,
    BRepOffsetAPI_MakePipe,
    BRepOffsetAPI_MakeThickSolid,
    BRepOffsetAPI_ThruSections,
)
from OCP.BRepPrimAPI import (
    BRepPrimAPI_MakeBox,
    BRepPrimAPI_MakeCone,
    BRepPrimAPI_MakeCylinder,
    BRepPrimAPI_MakePrism,
    BRepPrimAPI_MakeRevol,
    BRepPrimAPI_MakeSphere,
    BRepPrimAPI_MakeTorus,
)
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.GC import GC_MakeArcOfCircle
from OCP.GeomAbs import GeomAbs_C1, GeomAbs_C2, GeomAbs_Circle, GeomAbs_Line, GeomAbs_Plane
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_ReturnStatus
from OCP.Interface import Interface_Static
from OCP.Quantity import Quantity_Color, Quantity_TOC_RGB
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.STEPControl import STEPControl_AsIs, STEPControl_Reader
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopLoc import TopLoc_Location
from OCP.XCAFApp import XCAFApp_Application
from OCP.XCAFDoc import XCAFDoc_ColorType, XCAFDoc_DocumentTool
from OCP.IGESControl import IGESControl_Reader, IGESControl_Writer
from OCP.ShapeFix import ShapeFix_Shape
from OCP.BRepExtrema import BRepExtrema_DistShapeShape
from OCP.TopAbs import (
    TopAbs_EDGE,
    TopAbs_FACE,
    TopAbs_REVERSED,
    TopAbs_SHELL,
    TopAbs_SOLID,
    TopAbs_VERTEX,
    TopAbs_WIRE,
)
from OCP.TopoDS import TopoDS_Compound
from OCP.TopExp import TopExp, TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.collections import (
    Array1_gp_Pnt2d,
    IndexedMap_TopoDS_Shape_TopTools_ShapeMapHasher,
    List_TopoDS_Shape,
)
from OCP.gp import (
    gp_Ax1,
    gp_Ax2,
    gp_Ax3,
    gp_Circ,
    gp_Dir,
    gp_GTrsf,
    gp_Pln,
    gp_Pnt,
    gp_Pnt2d,
    gp_Trsf,
    gp_Vec,
)

AXES = {"x": (1.0, 0.0, 0.0), "y": (0.0, 1.0, 0.0), "z": (0.0, 0.0, 1.0)}
PLANES = {"XY": (0.0, 0.0, 1.0), "XZ": (0.0, 1.0, 0.0), "YZ": (1.0, 0.0, 0.0)}


def pnt(x, y, z=0.0):
    return gp_Pnt(float(x), float(y), float(z))


def positive(value, label):
    value = float(value)
    if value <= 0:
        raise ValueError(f"{label} must be positive")
    return value


def bbox(shape):
    box = Bnd_Box()
    BRepBndLib.Add_s(shape, box)
    return (
        (box.GetXMin(), box.GetYMin(), box.GetZMin()),
        (box.GetXMax(), box.GetYMax(), box.GetZMax()),
    )


def translated(shape, dx, dy, dz):
    trsf = gp_Trsf()
    trsf.SetTranslation(gp_Vec(float(dx), float(dy), float(dz)))
    return BRepBuilderAPI_Transform(shape, trsf, True).Shape()


def rotated(shape, axis, angle_degrees, origin=(0.0, 0.0, 0.0)):
    trsf = gp_Trsf()
    trsf.SetRotation(
        gp_Ax1(pnt(*origin), gp_Dir(*AXES[axis])), math.radians(float(angle_degrees))
    )
    return BRepBuilderAPI_Transform(shape, trsf, True).Shape()


def combine(shape, body, operation):
    """Boolean-combine a feature tool body into the running body.
    "new" is Fusion New Body (parity section 4): the tool becomes an
    additional body in the same component compound, existing bodies
    stay separate solids instead of being discarded/fused."""
    if shape is None:
        return body
    if operation == "new":
        builder = BRep_Builder()
        compound = TopoDS_Compound()
        builder.MakeCompound(compound)
        builder.Add(compound, shape)
        builder.Add(compound, body)
        return compound
    if operation == "cut":
        return BRepAlgoAPI_Cut(shape, body).Shape()
    if operation == "intersect":
        return BRepAlgoAPI_Common(shape, body).Shape()
    return BRepAlgoAPI_Fuse(shape, body).Shape()


def vec_sub(a, b):
    return tuple(a[i] - b[i] for i in range(3))


def vec_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vec_norm(a, label):
    length = math.sqrt(sum(v * v for v in a))
    if length < 1e-12:
        raise ValueError(f"{label} has zero length")
    return tuple(v / length for v in a)


def vec_rotate(a, axis, angle_degrees):
    axis = vec_norm(axis, "rotation axis")
    angle = math.radians(angle_degrees)
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    cross = vec_cross(axis, a)
    dot = sum(axis[i] * a[i] for i in range(3))
    return tuple(
        a[i] * cos_a + cross[i] * sin_a + axis[i] * dot * (1 - cos_a) for i in range(3)
    )


# Right-handed base frames: x cross y = normal.
BASE_FRAMES = {
    "XY": ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
    "XZ": ((1.0, 0.0, 0.0), (0.0, 0.0, -1.0), (0.0, 1.0, 0.0)),
    "YZ": ((0.0, 1.0, 0.0), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
}


def plane_frame(feature):
    """Construction plane -> (origin, x_axis, y_axis, normal)."""
    mode = feature.get("mode", "offset")
    if mode == "three-points":
        points = feature.get("points") or []
        if len(points) != 3:
            raise ValueError("three-points plane needs exactly three points")
        origin = tuple(float(v) for v in points[0])
        x_axis = vec_norm(vec_sub(points[1], points[0]), "plane X direction")
        normal = vec_norm(
            vec_cross(x_axis, vec_sub(points[2], points[0])), "plane normal"
        )
        return origin, x_axis, vec_cross(normal, x_axis), normal
    if mode == "tangent":
        # Tangent to a cylindrical face: origin is the tangent point,
        # normal radial, y along the axis, x circumferential. Mirrors
        # resolveTangentPlane (lib/cad/solid-tangent-plane.ts) exactly,
        # including the deterministic angle-0 reference radial.
        cyl = feature.get("tangentCylinder")
        if not cyl:
            raise ValueError("tangent plane needs a tangentCylinder")
        centre = tuple(float(v) for v in cyl.get("centre", [0, 0, 0]))
        axis = vec_norm(
            tuple(float(v) for v in cyl.get("axis", [0, 0, 1])),
            "tangent cylinder axis",
        )
        radius = float(cyl.get("radius", 0))
        if radius <= 0:
            raise ValueError("tangent cylinder radius must be positive")
        helper = (0.0, 0.0, 1.0) if abs(axis[2]) < 0.9 else (1.0, 0.0, 0.0)
        dot = sum(helper[i] * axis[i] for i in range(3))
        reference = vec_norm(
            tuple(helper[i] - dot * axis[i] for i in range(3)),
            "tangent plane reference radial",
        )
        normal = vec_rotate(reference, axis, float(cyl.get("angleDeg", 0)))
        if cyl.get("flip"):
            normal = tuple(-component for component in normal)
        origin = tuple(centre[i] + radius * normal[i] for i in range(3))
        return origin, vec_cross(axis, normal), axis, normal
    x_axis, y_axis, normal = BASE_FRAMES[feature.get("basePlane", "XY")]
    offset = float(feature.get("offset", 0))
    if mode == "midplane":
        offset = (offset + float(feature.get("offset2", offset))) / 2
    origin = tuple(offset * component for component in normal)
    if mode == "angle":
        axis = AXES[feature.get("rotationAxis", "x")]
        angle = float(feature.get("angle", 0))
        x_axis = vec_rotate(x_axis, axis, angle)
        y_axis = vec_rotate(y_axis, axis, angle)
        normal = vec_rotate(normal, axis, angle)
    elif mode not in ("offset", "midplane"):
        raise ValueError(f"unknown construction plane mode: {mode}")
    return origin, x_axis, y_axis, normal


def axis_frame(feature):
    """Construction axis -> (origin, direction)."""
    mode = feature.get("mode", "two-points")
    origin = tuple(float(v) for v in feature.get("origin", [0, 0, 0]))
    if mode == "origin":
        return origin, AXES[feature.get("axis", "z")]
    end = feature.get("end")
    if end is None:
        raise ValueError(f"construction axis mode {mode} needs an end/direction")
    if mode == "two-points":
        return origin, vec_norm(vec_sub(end, origin), "axis direction")
    if mode == "direction":
        return origin, vec_norm(tuple(float(v) for v in end), "axis direction")
    raise ValueError(f"unknown construction axis mode: {mode}")


def reference_geometry(design):
    entries = []
    for feature in design.get("features", []):
        kind = feature.get("kind")
        if feature.get("suppressed") or kind not in (
            "constructionPlane",
            "constructionAxis",
            "constructionPoint",
        ):
            continue
        entry = {
            "id": feature["id"],
            "kind": kind,
            "name": feature.get("name", kind),
            "visible": feature.get("visible", True),
        }
        if kind == "constructionPlane":
            origin, x_axis, y_axis, normal = plane_frame(feature)
            entry.update(
                origin=list(origin),
                xAxis=list(x_axis),
                yAxis=list(y_axis),
                normal=list(normal),
            )
        elif kind == "constructionAxis":
            origin, direction = axis_frame(feature)
            entry.update(origin=list(origin), direction=list(direction))
        else:
            entry["origin"] = [float(v) for v in feature.get("position", [0, 0, 0])]
        entries.append(entry)
    return entries


def construction_planes(design):
    return {
        f["id"]: plane_frame(f)
        for f in design.get("features", [])
        if f.get("kind") == "constructionPlane" and not f.get("suppressed")
    }


def on_frame(shape, frame):
    """Map XY-plane geometry onto a construction-plane frame."""
    origin, x_axis, _y_axis, normal = frame
    trsf = gp_Trsf()
    # OCCT SetTransformation(from, to) maps coordinates expressed in
    # `to` back into `from`; passing (construction, world) therefore
    # places XY geometry onto the construction frame.
    trsf.SetTransformation(
        gp_Ax3(pnt(*origin), gp_Dir(*normal), gp_Dir(*x_axis)),
        gp_Ax3(pnt(0, 0, 0), gp_Dir(0, 0, 1), gp_Dir(1, 0, 0)),
    )
    return BRepBuilderAPI_Transform(shape, trsf, True).Shape()


def profile_entities(entities):
    """Normal-role entities only: construction/centreline/reference
    entities never form profile faces or wires (parity §3)."""
    return [e for e in entities if e.get("role", "normal") == "normal"]


def sketch_faces(entities):
    """Closed profile faces from sketch entities (line/arc chains + circles)."""
    entities = profile_entities(entities)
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


def sketch_of(feature, sketches):
    sketch = sketches.get(feature.get("sketchId"))
    if sketch is None:
        raise ValueError(f"{feature.get('name')} references a missing sketch")
    return sketch


def sketch_frame(sketch, planes):
    """Resolved sketch frame (origin, x, y, normal) or None for the
    plain XY origin. Mirrors resolveSketchFrame in
    packages/client/src/lib/cad/sketch-planes.ts: construction plane, origin
    XY/XZ/YZ, planar top/bottom face, tangent-to-cylinder, then
    orientation (swap axes, flip normal)."""
    host = sketch.get("host") or {}
    plane_id = sketch.get("planeId") or (
        host.get("planeId") if host.get("kind") == "construction" else None
    )
    if plane_id:
        frame = planes.get(plane_id)
        if frame is None:
            raise ValueError(
                f"sketch {sketch.get('name')} references a missing construction plane"
            )
        origin, x_axis, y_axis, normal = frame
    elif host.get("kind") == "planar-face":
        offset = float(host.get("offset", 0))
        if host.get("face") == "bottom":
            origin, x_axis, y_axis, normal = (
                (0.0, 0.0, offset),
                (1.0, 0.0, 0.0),
                (0.0, -1.0, 0.0),
                (0.0, 0.0, -1.0),
            )
        else:
            origin, x_axis, y_axis, normal = (0.0, 0.0, offset), *BASE_FRAMES["XY"]
    elif host.get("kind") == "tangent-cylinder":
        centre = host.get("centre") or [0, 0]
        radius = max(0.001, float(host.get("radius", 10)))
        angle = math.radians(float(host.get("angleDeg", 0)))
        normal = (math.cos(angle), math.sin(angle), 0.0)
        origin = (
            float(centre[0]) + radius * normal[0],
            float(centre[1]) + radius * normal[1],
            0.0,
        )
        x_axis = (-math.sin(angle), math.cos(angle), 0.0)
        y_axis = (0.0, 0.0, 1.0)
    else:
        plane = host.get("plane") or sketch.get("plane") or "XY"
        if plane == "XY" and not sketch.get("orientation"):
            return None
        origin = (0.0, 0.0, 0.0)
        x_axis, y_axis, normal = BASE_FRAMES.get(plane, BASE_FRAMES["XY"])
    orientation = sketch.get("orientation") or {}
    if orientation.get("swapAxes"):
        x_axis, y_axis = y_axis, x_axis
        normal = vec_norm(vec_cross(x_axis, y_axis), "sketch normal")
    if orientation.get("flipNormal"):
        y_axis = tuple(-c if c else 0.0 for c in y_axis)
        normal = tuple(-c if c else 0.0 for c in normal)
    return origin, x_axis, y_axis, normal


def profile_body(feature, sketches, planes=None):
    sketch = sketch_of(feature, sketches)
    faces = sketch_faces(sketch.get("entities", []))
    frame = sketch_frame(sketch, planes or {})
    if frame is not None:
        faces = [on_frame(face, frame) for face in faces]
    return faces


def sketch_wires(entities):
    """Profile wires, open or closed (surface/rib profiles)."""
    entities = profile_entities(entities)
    wires = []
    builder = BRepBuilderAPI_MakeWire()
    has_wire = False
    for e in entities:
        kind = e.get("type")
        if kind == "line":
            builder.Add(
                BRepBuilderAPI_MakeEdge(pnt(e["x1"], e["y1"]), pnt(e["x2"], e["y2"])).Edge()
            )
            has_wire = True
        elif kind == "arc":
            arc = GC_MakeArcOfCircle(
                pnt(e["x1"], e["y1"]), pnt(e["xm"], e["ym"]), pnt(e["x2"], e["y2"])
            ).Value()
            builder.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
            has_wire = True
        elif kind == "circle":
            axis = gp_Ax2(pnt(e["cx"], e["cy"]), gp_Dir(0, 0, 1))
            circ = gp_Circ(axis, float(e["r"]))
            wires.append(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(circ).Edge()).Wire())
        else:
            raise ValueError(f"unknown sketch entity type: {kind}")
    if has_wire:
        wires.append(builder.Wire())
    if not wires:
        raise ValueError("sketch has no profile")
    return wires


def profile_wires(feature, sketches, planes=None):
    sketch = sketch_of(feature, sketches)
    wires = sketch_wires(sketch.get("entities", []))
    frame = sketch_frame(sketch, planes or {})
    if frame is not None:
        wires = [on_frame(wire, frame) for wire in wires]
    return wires, frame


def fuse_all(shapes):
    body = shapes[0]
    for extra in shapes[1:]:
        body = BRepAlgoAPI_Fuse(body, extra).Shape()
    return body


def extrude_tool(feature, sketches, planes=None, shape=None):
    depth = float(feature.get("depth", 10))
    if depth == 0:
        raise ValueError("extrude depth must be non-zero")
    sketch = sketch_of(feature, sketches)
    frame = sketch_frame(sketch, planes or {})
    normal = frame[3] if frame else (0.0, 0.0, 1.0)
    origin_z = frame[0][2] if frame else 0.0
    extent = feature.get("extent", "distance")
    depth2 = float(feature.get("depth2", 0))
    if extent == "symmetric":
        total, shift = depth, -depth / 2
    elif extent == "two-sided":
        total, shift = depth + depth2, -depth2
        if total == 0:
            raise ValueError("two-sided extrude total depth must be non-zero")
    elif extent == "through-all":
        if shape is None:
            raise ValueError("through-all extrude needs a body first")
        (_, _, zmin), (_, _, zmax) = bbox(shape)
        # Span the whole body along the normal, starting below it.
        total = (zmax - zmin + 2) * (1 if depth > 0 else -1)
        shift = (zmin - 1 - origin_z) if depth > 0 else (zmax + 1 - origin_z)
    elif extent == "to-object":
        target_z = feature.get("targetZ")
        if target_z is None:
            raise ValueError("to-object extrude needs targetZ")
        if abs(normal[2]) < 0.999:
            raise ValueError("to-object extrude needs a Z-facing sketch plane")
        total, shift = float(target_z) - origin_z, 0.0
        if total == 0:
            raise ValueError("to-object extrude target is on the sketch plane")
    else:
        total, shift = depth, 0.0
    vector = gp_Vec(*(component * total for component in normal))
    solids = [
        BRepPrimAPI_MakePrism(face, vector).Shape()
        for face in profile_body(feature, sketches, planes)
    ]
    body = fuse_all(solids)
    if shift:
        body = translated(body, *(component * shift for component in normal))
    thin_wall = float(feature.get("thinWall", 0))
    if thin_wall:
        body = thin_wall_body(body, thin_wall, feature.get("thinSide", "inside"))
    taper = float(feature.get("taperAngle", 0))
    if taper:
        body = draft_body(body, {"angle": taper})
    return body


def thin_wall_body(body, thickness, side):
    """Hollow a prism into a thin wall open at both ends."""
    positive(thickness, "thin wall thickness")
    if side == "inside":
        return shell_body(
            body, {"thickness": thickness, "direction": "inside", "openFaces": "top-bottom"}
        )
    if side == "outside":
        return shell_body(
            body, {"thickness": thickness, "direction": "outside", "openFaces": "top-bottom"}
        )
    if side == "both":
        half = thickness / 2
        return fuse_all(
            [
                shell_body(
                    body,
                    {"thickness": half, "direction": "inside", "openFaces": "top-bottom"},
                ),
                shell_body(
                    body,
                    {"thickness": half, "direction": "outside", "openFaces": "top-bottom"},
                ),
            ]
        )
    raise ValueError(f"unknown thin wall side: {side}")


def revolve_tool(feature, sketches, planes=None):
    angle = float(feature.get("angle", 360))
    if angle == 0 or abs(angle) > 360:
        raise ValueError("revolve angle must be within ±360 degrees")
    sketch = sketch_of(feature, sketches)
    frame = sketch_frame(sketch, planes or {})
    if frame is not None:
        origin = frame[0]
        direction = frame[1] if feature.get("axis", "y") == "x" else frame[2]
    else:
        origin, direction = (0.0, 0.0, 0.0), AXES[feature.get("axis", "y")]
    axis = gp_Ax1(pnt(*origin), gp_Dir(*direction))
    solids = [
        BRepPrimAPI_MakeRevol(face, axis, math.radians(angle)).Shape()
        for face in profile_body(feature, sketches, planes)
    ]
    body = fuse_all(solids)
    if feature.get("symmetric") and abs(angle) < 360:
        trsf = gp_Trsf()
        trsf.SetRotation(axis, math.radians(-angle / 2))
        body = BRepBuilderAPI_Transform(body, trsf, True).Shape()
    return body


def primitive_tool(feature):
    """Primitive centred on origin; size semantics per shape (contract)."""
    shape_kind = feature.get("shape")
    size = [float(v) for v in feature.get("size", [10, 10, 10])]
    ox, oy, oz = (float(v) for v in feature.get("origin", [0, 0, 0]))
    if shape_kind == "box":
        dx, dy, dz = (positive(v, "box size") for v in size)
        return BRepPrimAPI_MakeBox(pnt(ox - dx / 2, oy - dy / 2, oz - dz / 2), dx, dy, dz).Shape()
    if shape_kind == "cylinder":
        radius, height = positive(size[0], "cylinder radius"), positive(size[1], "cylinder height")
        axis = gp_Ax2(pnt(ox, oy, oz - height / 2), gp_Dir(0, 0, 1))
        return BRepPrimAPI_MakeCylinder(axis, radius, height).Shape()
    if shape_kind == "sphere":
        return BRepPrimAPI_MakeSphere(pnt(ox, oy, oz), positive(size[0], "sphere radius")).Shape()
    if shape_kind == "cone":
        r_bottom = positive(size[0], "cone bottom radius")
        r_top = float(size[1])
        height = positive(size[2], "cone height")
        if r_top < 0:
            raise ValueError("cone top radius must not be negative")
        axis = gp_Ax2(pnt(ox, oy, oz - height / 2), gp_Dir(0, 0, 1))
        return BRepPrimAPI_MakeCone(axis, r_bottom, r_top, height).Shape()
    if shape_kind == "torus":
        major = positive(size[0], "torus major radius")
        minor = positive(size[1], "torus minor radius")
        axis = gp_Ax2(pnt(ox, oy, oz), gp_Dir(0, 0, 1))
        return BRepPrimAPI_MakeTorus(axis, major, minor).Shape()
    raise ValueError(f"unknown primitive shape: {shape_kind}")


def subshapes(shape, kind):
    shape_map = IndexedMap_TopoDS_Shape_TopTools_ShapeMapHasher()
    TopExp.MapShapes_s(shape, kind, shape_map)
    return [shape_map.FindKey(i) for i in range(1, shape_map.Extent() + 1)]


def as_wire(shape):
    """TopoDS_Wire for ThruSections.AddWire: transforms (translated /
    scaled / on-frame) return a plain TopoDS_Shape, which OCP rejects
    even when the underlying shape is a wire — cast, or extract the
    single wire from a compound."""
    if shape.ShapeType() == TopAbs_WIRE:
        return TopoDS.Wire(shape)
    wires = subshapes(shape, TopAbs_WIRE)
    if len(wires) != 1:
        raise ValueError(f"expected a single wire, found {len(wires)}")
    return TopoDS.Wire(wires[0])


def wire_from_points(points, close=True):
    builder = BRepBuilderAPI_MakeWire()
    pts = [tuple(float(c) for c in point) for point in points]
    if len(pts) < 2:
        raise ValueError("wire needs at least two points")
    count = len(pts) if close else len(pts) - 1
    for i in range(count):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        if math.dist(a, b) > 1e-12:
            builder.Add(BRepBuilderAPI_MakeEdge(pnt(*a), pnt(*b)).Edge())
    return builder.Wire()


def face_from_points(points):
    return BRepBuilderAPI_MakeFace(wire_from_points(points), True).Face()


def loft_wires(wires, ruled=True):
    maker = BRepOffsetAPI_ThruSections(False, ruled, 1e-6)
    for wire in wires:
        maker.AddWire(as_wire(wire))
    maker.Build()
    if not maker.IsDone():
        raise ValueError("loft failed: sections may be incompatible")
    return maker.Shape()


def shape_centroid(shape):
    props = GProp_GProps()
    BRepGProp.SurfaceProperties_s(shape, props)
    if abs(props.Mass()) < 1e-12:
        BRepGProp.VolumeProperties_s(shape, props)
    centre = props.CentreOfMass()
    return (centre.X(), centre.Y(), centre.Z())


def compound_of(shapes):
    if len(shapes) == 1:
        return shapes[0]
    builder = BRep_Builder()
    compound = TopoDS_Compound()
    builder.MakeCompound(compound)
    for shape in shapes:
        builder.Add(compound, shape)
    return compound


def split_shape_by_plane(shape, point, normal, keep):
    """Split a sheet/solid by a plane; keep 'positive' (normal side),
    'negative', or 'both'. Sheets select split faces by centroid —
    boolean Common of a face with a half-space box keeps the whole
    face in OCCT, which is how trim silently no-opped."""
    length = math.sqrt(sum(c * c for c in normal)) or 1.0
    normal = tuple(c / length for c in normal)
    (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
    span = max(xmax - xmin, ymax - ymin, zmax - zmin, 1.0) * 2 + 10
    face = BRepBuilderAPI_MakeFace(
        gp_Pln(pnt(*point), gp_Dir(*normal)), -span, span, -span, span
    ).Face()
    splitter = BRepAlgoAPI_Splitter()
    arguments = List_TopoDS_Shape()
    arguments.Append(shape)
    tools = List_TopoDS_Shape()
    tools.Append(face)
    splitter.SetArguments(arguments)
    splitter.SetTools(tools)
    splitter.Build()
    if not splitter.IsDone():
        raise ValueError("split by plane failed")
    result = splitter.Shape()
    if keep == "both":
        return result
    solids = subshapes(result, TopAbs_SOLID)
    parts = solids if solids else subshapes(result, TopAbs_FACE)
    kept = []
    for part in parts:
        centre = shape_centroid(part)
        side = sum((centre[i] - point[i]) * normal[i] for i in range(3))
        if (keep == "positive" and side >= -1e-7) or (keep == "negative" and side <= 1e-7):
            kept.append(part)
    if not kept:
        raise ValueError("split plane misses the body")
    return compound_of(kept)


def edge_matches(edge, selector):
    if selector == "all":
        return True
    curve = BRepAdaptor_Curve(edge)
    if curve.GetType() == GeomAbs_Line:
        direction = curve.Line().Direction()
        if selector == "vertical":
            return abs(direction.Z()) > 0.999
        if selector == "horizontal":
            return abs(direction.Z()) < 0.001
    if curve.GetType() == GeomAbs_Circle and selector == "horizontal":
        return abs(curve.Circle().Axis().Direction().Z()) > 0.999
    return False


def selected_edges(shape, selector):
    edges = [TopoDS.Edge(e) for e in subshapes(shape, TopAbs_EDGE)]
    chosen = [e for e in edges if edge_matches(e, selector)]
    if not chosen:
        raise ValueError(f"no {selector} edges on the body to dress up")
    return chosen


def edge_endpoints(edge):
    """[(point, unit tangent)] at both ends of an edge."""
    curve = BRepAdaptor_Curve(edge)
    ends = []
    for u in (curve.FirstParameter(), curve.LastParameter()):
        point, tangent = gp_Pnt(), gp_Vec()
        curve.D1(u, point, tangent)
        length = tangent.Magnitude()
        unit = (
            (tangent.X() / length, tangent.Y() / length, tangent.Z() / length)
            if length > 1e-12
            else (0.0, 0.0, 0.0)
        )
        ends.append(((point.X(), point.Y(), point.Z()), unit))
    return ends


def tangent_chain_edges(shape, chosen):
    """Expand a selection along tangent-continuous edges (slice 29):
    edges sharing a vertex whose end tangents are parallel. Identity
    is IsSame — TopoDS wrappers are recreated per traversal."""
    all_edges = [TopoDS.Edge(e) for e in subshapes(shape, TopAbs_EDGE)]
    ends = [edge_endpoints(e) for e in all_edges]
    selected = {
        i
        for i, edge in enumerate(all_edges)
        if any(edge.IsSame(picked) for picked in chosen)
    }
    frontier = list(selected)
    while frontier:
        current = frontier.pop()
        for point, tangent in ends[current]:
            for i, candidate_ends in enumerate(ends):
                if i in selected:
                    continue
                for other_point, other_tangent in candidate_ends:
                    same_vertex = all(
                        abs(a - b) < 1e-7 for a, b in zip(point, other_point)
                    )
                    parallel = (
                        abs(sum(a * b for a, b in zip(tangent, other_tangent)))
                        > 0.999
                    )
                    if same_vertex and parallel:
                        selected.add(i)
                        frontier.append(i)
                        break
    return [all_edges[i] for i in sorted(selected)]


def face_set_edges(shape, face_set):
    """Edges adjacent to planar faces of a set (top/bottom/side)."""
    chosen = []
    for raw in subshapes(shape, TopAbs_FACE):
        face = TopoDS.Face(raw)
        surface = BRepAdaptor_Surface(face)
        if surface.GetType() != GeomAbs_Plane:
            continue
        nz = surface.Plane().Axis().Direction().Z()
        if face.Orientation() == TopAbs_REVERSED:
            nz = -nz
        matches = (
            (face_set == "top" and nz > 0.999)
            or (face_set == "bottom" and nz < -0.999)
            or (face_set == "side" and abs(nz) < 0.001)
        )
        if not matches:
            continue
        for edge in subshapes(face, TopAbs_EDGE):
            if not any(edge.IsSame(picked) for picked in chosen):
                chosen.append(TopoDS.Edge(edge))
    if not chosen:
        raise ValueError(f"no {face_set} face edges on the body to fillet")
    return chosen


def dress_up_edges(shape, feature):
    mode = feature.get("mode", "constant")
    if mode in ("face", "full-round"):
        face_set = feature.get("faceSet", "top")
        chosen = face_set_edges(shape, face_set)
        if mode == "full-round":
            opposite = {"top": ["bottom"], "bottom": ["top"], "side": ["top", "bottom"]}
            for other in opposite.get(face_set, []):
                for edge in face_set_edges(shape, other):
                    if not any(edge.IsSame(picked) for picked in chosen):
                        chosen.append(edge)
    else:
        chosen = selected_edges(shape, feature.get("edges", "all"))
    if feature.get("tangentChain"):
        chosen = tangent_chain_edges(shape, chosen)
    return chosen


def fillet_law(feature, radius):
    """Station law [(at, radius)] mirroring packages/client/src/lib/cad/dress-up.ts."""
    law = []
    stations = feature.get("stations") or []
    by_at = {}
    for station in stations[:64]:
        try:
            at, r = float(station["at"]), float(station["radius"])
        except (KeyError, TypeError, ValueError):
            continue
        if r > 0 and math.isfinite(at) and math.isfinite(r):
            by_at[min(1.0, max(0.0, at))] = r
    law = sorted(by_at.items())[:16]
    if len(law) == 1:
        law = []
    if not law and feature.get("mode") == "variable":
        end = float(feature.get("radiusEnd") or radius)
        if end > 0 and end != radius:
            law = [(0.0, radius), (1.0, end)]
    setback = float(feature.get("cornerSetback") or 0)
    if setback > 0:
        clamped = min(0.45, setback)
        corner = float(feature.get("setbackRadius") or radius * 0.25)
        base = law or [(0.0, radius), (1.0, radius)]

        def radius_at(t):
            if t <= base[0][0]:
                return base[0][1]
            if t >= base[-1][0]:
                return base[-1][1]
            for i in range(1, len(base)):
                if t <= base[i][0]:
                    span = base[i][0] - base[i - 1][0]
                    f = (t - base[i - 1][0]) / span if span else 0
                    return base[i - 1][1] + f * (base[i][1] - base[i - 1][1])
            return base[-1][1]

        merged = dict(base)
        merged[0.0] = corner
        merged[clamped] = radius_at(clamped)
        merged[1 - clamped] = radius_at(1 - clamped)
        merged[1.0] = corner
        law = sorted(merged.items())
    return law


def fillet_body(shape, feature):
    radius = positive(feature.get("radius", 1), "fillet radius")
    if feature.get("mode") == "chord" and feature.get("chordLength"):
        chord = positive(feature["chordLength"], "fillet chord length")
        dihedral = min(179.0, max(1.0, float(feature.get("dihedralDeg") or 90)))
        radius = chord / (2 * math.cos(math.radians(dihedral) / 2))
    law = fillet_law(feature, radius)
    maker = BRepFilletAPI_MakeFillet(shape)
    if feature.get("continuity") == "curvature":
        maker.SetContinuity(GeomAbs_C2, 0.01)
    else:
        maker.SetContinuity(GeomAbs_C1, 0.01)
    sampled = []
    if law:
        def law_radius(t):
            if t <= law[0][0]:
                return law[0][1]
            if t >= law[-1][0]:
                return law[-1][1]
            for i in range(1, len(law)):
                if t <= law[i][0]:
                    span = law[i][0] - law[i - 1][0]
                    f = (t - law[i - 1][0]) / span if span else 0
                    return law[i - 1][1] + f * (law[i][1] - law[i - 1][1])
            return law[-1][1]

        sampled = [(i / 16, law_radius(i / 16)) for i in range(17)]
    for edge in dress_up_edges(shape, feature):
        if sampled:
            points = Array1_gp_Pnt2d(1, len(sampled))
            for i, (at, r) in enumerate(sampled, start=1):
                points.SetValue(i, gp_Pnt2d(at, r))
            maker.Add(points, edge)
        else:
            maker.Add(radius, edge)
    maker.Build()
    if not maker.IsDone():
        raise ValueError("fillet failed: radius too large for the selected edges")
    return maker.Shape()


def chamfer_body(shape, feature):
    distance = positive(feature.get("distance", 1), "chamfer distance")
    mode = feature.get("mode") or (
        "two-distance" if feature.get("distance2") else "equal"
    )
    if mode == "two-distance":
        distance2 = positive(feature.get("distance2") or distance, "chamfer distance2")
    elif mode == "distance-angle":
        angle = min(89.0, max(1.0, float(feature.get("angleDeg") or 45)))
        distance2 = distance * math.tan(math.radians(angle))
    else:
        distance2 = distance
    if feature.get("flip"):
        distance, distance2 = distance2, distance
    maker = BRepFilletAPI_MakeChamfer(shape)
    faces = [TopoDS.Face(f) for f in subshapes(shape, TopAbs_FACE)]
    for edge in dress_up_edges(shape, feature):
        if abs(distance - distance2) < 1e-12:
            maker.Add(distance, edge)
        else:
            reference = next(
                (
                    face
                    for face in faces
                    if any(edge.IsSame(e) for e in subshapes(face, TopAbs_EDGE))
                ),
                None,
            )
            if reference is None:
                raise ValueError("chamfer: no face adjacent to a selected edge")
            maker.Add(distance, distance2, edge, reference)
    maker.Build()
    if not maker.IsDone():
        raise ValueError("chamfer failed: distance too large for the selected edges")
    return maker.Shape()


def planar_faces_at(shape, z_target):
    chosen = []
    for raw in subshapes(shape, TopAbs_FACE):
        face = TopoDS.Face(raw)
        surface = BRepAdaptor_Surface(face)
        if surface.GetType() != GeomAbs_Plane:
            continue
        if abs(surface.Plane().Axis().Direction().Z()) < 0.999:
            continue
        props = GProp_GProps()
        BRepGProp.SurfaceProperties_s(face, props)
        if abs(props.CentreOfMass().Z() - z_target) < 1e-6:
            chosen.append(face)
    return chosen


def shell_body(shape, feature):
    thickness = positive(feature.get("thickness", 1), "shell thickness")
    direction = feature.get("direction", "inside")
    open_faces = feature.get("openFaces", "top")
    (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
    remove = List_TopoDS_Shape()
    if open_faces in ("top", "top-bottom"):
        for face in planar_faces_at(shape, zmax):
            remove.Append(face)
    if open_faces in ("bottom", "top-bottom"):
        for face in planar_faces_at(shape, zmin):
            remove.Append(face)
    if open_faces != "none" and remove.IsEmpty():
        raise ValueError(f"shell: no planar {open_faces} face to open")
    signed = -thickness if direction == "inside" else thickness
    maker = BRepOffsetAPI_MakeThickSolid()
    maker.MakeThickSolidByJoin(shape, remove, signed, 1e-6)
    if not maker.IsDone():
        raise ValueError("shell failed: thickness too large for the body")
    return maker.Shape()


def draft_side(shape, angle, pull, parting, axis=None):
    """Draft planar side faces (normal perpendicular to pull) about
    the neutral/parting plane at `parting` along the pull axis."""
    maker = BRepOffsetAPI_DraftAngle(shape)
    added = 0
    for raw in subshapes(shape, TopAbs_FACE):
        face = TopoDS.Face(raw)
        surface = BRepAdaptor_Surface(face)
        if surface.GetType() != GeomAbs_Plane:
            continue
        normal = surface.Plane().Axis().Direction()
        if abs(normal.X() * pull[0] + normal.Y() * pull[1] + normal.Z() * pull[2]) > 0.001:
            continue
        # Neutral plane sits at coordinate `parting` along the axis,
        # whichever way the pull points.
        plane_point = tuple(parting * c for c in (axis or pull))
        maker.Add(
            face,
            gp_Dir(*pull),
            math.radians(angle),
            gp_Pln(pnt(*plane_point), gp_Dir(*pull)),
        )
        added += 1
    if added == 0:
        raise ValueError("draft: no planar side faces for this pull direction")
    maker.Build()
    if not maker.IsDone():
        raise ValueError("draft failed for this body and angle")
    return maker.Shape()


def draft_body(shape, feature):
    """Draft depth (slice 31): pull axis/flip, parting plane, and
    split-face draft (both directions from the parting plane)."""
    angle = float(feature.get("angle", 5))
    if angle == 0 or abs(angle) >= 89:
        raise ValueError("draft angle must be within \u00b189 degrees")
    axis_name = feature.get("pullAxis", "z")
    if axis_name not in AXES:
        raise ValueError(f"unknown draft pull axis: {axis_name}")
    sign = -1.0 if feature.get("flip") else 1.0
    pull = tuple(sign * c for c in AXES[axis_name])
    axis_index = "xyz".index(axis_name)
    lo, hi = bbox(shape)
    parting = feature.get("partingOffset")
    parting = float(parting) if parting is not None else lo[axis_index]
    if not feature.get("split"):
        return draft_side(shape, angle, pull, parting, axis=AXES[axis_name])
    angle2 = float(feature.get("angle2", angle))
    if angle2 == 0 or abs(angle2) >= 89:
        raise ValueError("second-side draft angle must be within \u00b189 degrees")
    if not lo[axis_index] < parting < hi[axis_index]:
        raise ValueError("split draft: parting plane must lie inside the body")
    # Halve at the parting plane with a half-space box, draft each
    # side in opposite directions from the plane, fuse back.
    span = max([hi[i] - lo[i] for i in range(3)] + [1.0]) * 2 + 10
    centre = tuple((lo[i] + hi[i]) / 2 for i in range(3))
    corner = [centre[i] - span / 2 for i in range(3)]
    corner[axis_index] = parting
    tool = BRepPrimAPI_MakeBox(pnt(*corner), span, span, span).Shape()
    upper = BRepAlgoAPI_Common(shape, tool).Shape()
    lower = BRepAlgoAPI_Cut(shape, tool).Shape()
    # Upper side tapers along +axis, lower side along -axis; the
    # pull flip swaps which angle belongs to which side.
    upper_angle, lower_angle = (angle2, angle) if sign < 0 else (angle, angle2)
    upper = draft_side(upper, upper_angle, AXES[axis_name], parting, axis=AXES[axis_name])
    lower = draft_side(
        lower,
        lower_angle,
        tuple(-c for c in AXES[axis_name]),
        parting,
        axis=AXES[axis_name],
    )
    return fuse_all([lower, upper])


def cylinder_tool(x, y, z_bottom, radius, height):
    axis = gp_Ax2(pnt(x, y, z_bottom), gp_Dir(0, 0, 1))
    return BRepPrimAPI_MakeCylinder(axis, radius, height).Shape()


def hole_tool(shape, feature):
    """Hole(s) drilled down from the body's top plane (parity §4).

    Centres/diameter/depth type arrive server-resolved
    (resolvedCentres/resolvedDiameter/resolvedDepthType) with legacy
    position/diameter/throughAll fallbacks for direct kernel calls.
    """
    centres = feature.get("resolvedCentres") or [
        feature.get("position", [0, 0]),
        *(feature.get("placements") or []),
    ]
    diameter = positive(
        feature.get("resolvedDiameter", feature.get("diameter", 5)), "hole diameter"
    )
    (_, _, zmin), (_, _, zmax) = bbox(shape)
    depth_type = feature.get("resolvedDepthType") or feature.get("depthType") or (
        "through-all" if feature.get("throughAll") else "distance"
    )
    through = depth_type == "through-all"
    if through:
        depth = zmax - zmin + 2
        top = zmax + 1
    elif depth_type == "to-object":
        target_z = float(feature.get("targetZ", zmin))
        if target_z >= zmax:
            raise ValueError("hole to-object targetZ must be below the top face")
        depth = zmax - target_z
        top = zmax
    else:
        depth = positive(feature.get("depth", 5), "hole depth")
        top = zmax
    tools = []
    for centre in centres:
        x, y = (float(v) for v in centre)
        tools.append(cylinder_tool(x, y, top - depth, diameter / 2, depth))
        hole_type = feature.get("holeType", "simple")
        if hole_type in ("counterbore", "spotface"):
            cb_diameter = positive(
                feature.get("counterboreDiameter", diameter * 2), "counterbore diameter"
            )
            cb_depth = positive(feature.get("counterboreDepth", 2), "counterbore depth")
            if cb_diameter <= diameter:
                raise ValueError("counterbore diameter must exceed hole diameter")
            tools.append(cylinder_tool(x, y, zmax - cb_depth, cb_diameter / 2, cb_depth))
        elif hole_type == "countersink":
            cs_diameter = positive(
                feature.get("countersinkDiameter", diameter * 2), "countersink diameter"
            )
            cs_angle = float(feature.get("countersinkAngle", 90))
            if cs_diameter <= diameter:
                raise ValueError("countersink diameter must exceed hole diameter")
            if cs_angle <= 0 or cs_angle >= 180:
                raise ValueError("countersink angle must be within 0–180 degrees")
            sink_depth = (cs_diameter - diameter) / 2 / math.tan(math.radians(cs_angle / 2))
            axis = gp_Ax2(pnt(x, y, zmax - sink_depth), gp_Dir(0, 0, 1))
            tools.append(
                BRepPrimAPI_MakeCone(axis, diameter / 2, cs_diameter / 2, sink_depth).Shape()
            )
        elif hole_type != "simple":
            raise ValueError(f"unknown hole type: {hole_type}")
        drill_angle = float(feature.get("drillPointAngle", 0))
        if drill_angle and not through:
            if drill_angle <= 0 or drill_angle >= 180:
                raise ValueError("drill point angle must be within 0–180 degrees")
            tip_depth = diameter / 2 / math.tan(math.radians(drill_angle / 2))
            axis = gp_Ax2(pnt(x, y, top - depth - tip_depth), gp_Dir(0, 0, 1))
            tools.append(BRepPrimAPI_MakeCone(axis, 0.0, diameter / 2, tip_depth).Shape())
    if not tools:
        raise ValueError("hole needs at least one centre")
    return fuse_all(tools)


def thread_body(shape, feature):
    """Cosmetic thread = identity; modelled = helical triangular
    profile sweep (parity §4). Internal cuts the groove into the
    minor-diameter wall, external fuses the ridge onto the shaft.
    Nominal/pitch/minor arrive server-resolved from the catalogue.
    """
    if feature.get("mode", "cosmetic") != "modelled":
        return shape
    nominal = positive(feature.get("resolvedNominal", 6), "thread nominal diameter")
    pitch = positive(feature.get("resolvedPitch", 1), "thread pitch")
    minor = positive(feature.get("resolvedMinor", nominal - pitch), "thread minor diameter")
    x, y = (float(v) for v in feature.get("position", [0, 0]))
    (_, _, zmin), (_, _, zmax) = bbox(shape)
    offset = max(0.0, float(feature.get("offset", 0)))
    if feature.get("lengthType") == "partial":
        length = positive(feature.get("length", pitch * 4), "thread length")
    else:
        length = zmax - zmin - offset
    length = min(length, zmax - zmin - offset)
    if length < pitch:
        raise ValueError("thread length must cover at least one pitch")
    revolutions = length / pitch
    if revolutions > 400:
        raise ValueError("modelled thread exceeds 400 revolutions")
    internal = bool(feature.get("internal", True))
    # Groove/ridge triangle in the radial-axial plane: base spans
    # 0.9 pitch at the minor radius, apex reaches the nominal radius.
    r_base = minor / 2
    r_apex = nominal / 2
    z_top = zmax - offset
    sign = -1.0 if (feature.get("thread") or {}).get("handedness") == "left" else 1.0
    r_mid = (r_base + r_apex) / 2

    def helix_point(t):
        angle = sign * 2 * math.pi * revolutions * t
        return pnt(x + r_mid * math.cos(angle), y + r_mid * math.sin(angle), z_top - length * t)

    segments = max(16, int(math.ceil(revolutions * 12)))
    builder = BRepBuilderAPI_MakeWire()
    for i in range(segments):
        arc = GC_MakeArcOfCircle(
            helix_point(i / segments),
            helix_point((i + 0.5) / segments),
            helix_point((i + 1) / segments),
        ).Value()
        builder.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
    spine = builder.Wire()
    # Triangular section at the helix start (angle 0): radial = +X,
    # axial = Z; the pipe sweep orients it along the spine.
    half = pitch * 0.45
    corners = [
        pnt(x + r_base, y, z_top + half),
        pnt(x + r_base, y, z_top - half),
        pnt(x + r_apex, y, z_top),
    ]
    wire_builder = BRepBuilderAPI_MakeWire()
    for i in range(3):
        wire_builder.Add(
            BRepBuilderAPI_MakeEdge(corners[i], corners[(i + 1) % 3]).Edge()
        )
    face = BRepBuilderAPI_MakeFace(wire_builder.Wire(), True).Face()
    groove = BRepOffsetAPI_MakePipe(spine, face).Shape()
    if internal:
        return BRepAlgoAPI_Cut(shape, groove).Shape()
    return BRepAlgoAPI_Fuse(shape, groove).Shape()


def mirror_body(shape, feature):
    # Slice 30: arbitrary plane point/normal, bbox extreme face, or
    # the legacy origin plane + offset.
    if feature.get("planeNormal") is not None or feature.get("planePoint") is not None:
        normal = tuple(float(v) for v in feature.get("planeNormal", (0, 0, 1)))
        point = tuple(float(v) for v in feature.get("planePoint", (0, 0, 0)))
        if math.sqrt(sum(v * v for v in normal)) <= 1e-12:
            normal = (0.0, 0.0, 1.0)
    elif feature.get("face") in ("top", "bottom", "front", "back", "left", "right"):
        (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
        faces = {
            "top": ((0.0, 0.0, zmax), (0.0, 0.0, 1.0)),
            "bottom": ((0.0, 0.0, zmin), (0.0, 0.0, -1.0)),
            "front": ((0.0, ymin, 0.0), (0.0, -1.0, 0.0)),
            "back": ((0.0, ymax, 0.0), (0.0, 1.0, 0.0)),
            "left": ((xmin, 0.0, 0.0), (-1.0, 0.0, 0.0)),
            "right": ((xmax, 0.0, 0.0), (1.0, 0.0, 0.0)),
        }
        point, normal = faces[feature["face"]]
    else:
        plane = feature.get("plane", "YZ")
        offset = float(feature.get("offset", 0))
        normal = PLANES[plane]
        point = tuple(offset * component for component in normal)
    trsf = gp_Trsf()
    trsf.SetMirror(gp_Ax2(pnt(*point), gp_Dir(*normal)))
    mirrored = BRepBuilderAPI_Transform(shape, trsf, True).Shape()
    return combine(shape, mirrored, feature.get("operation", "join"))


def _unit(vector, fallback):
    norm = math.sqrt(sum(v * v for v in vector))
    if norm <= 1e-12:
        return fallback
    return tuple(v / norm for v in vector)


def _path_stations(path, count, spacing_type, spacing, extent):
    points = []
    for raw in path[:1000]:
        point = tuple(float(v) for v in raw)
        if not points or math.dist(point, points[-1]) > 1e-12:
            points.append(point)
    if len(points) < 2:
        raise ValueError("path pattern needs at least two path points")
    segments = []
    total = 0.0
    for start, end in zip(points, points[1:]):
        seg_len = math.dist(start, end)
        segments.append((start, end, seg_len, total))
        total += seg_len
    if spacing_type == "extent":
        step = max(0.0, extent) / (count - 1) if count > 1 else 0.0
    else:
        step = max(0.0, spacing)
    stations = []
    for i in range(count):
        distance = min(i * step, total)
        seg = next((s for s in segments if distance <= s[3] + s[2]), segments[-1])
        start, end, seg_len, seg_start = seg
        t = (distance - seg_start) / seg_len if seg_len > 0 else 0.0
        point = tuple(start[k] + (end[k] - start[k]) * t for k in range(3))
        tangent = _unit(tuple(end[k] - start[k] for k in range(3)), (1.0, 0.0, 0.0))
        stations.append((point, tangent))
    return stations


def pattern_body(shape, feature):
    suppressed = set(feature.get("suppressedInstances") or [])
    copies = []
    pattern_type = feature.get("patternType", "rectangular")
    if pattern_type == "rectangular":
        counts = [int(v) for v in feature.get("counts", [2, 1, 1])]
        spacing = [float(v) for v in feature.get("spacing", [10, 10, 10])]
        if any(c < 1 or c > 100 for c in counts):
            raise ValueError("pattern counts must be within 1-100 per direction")
        if feature.get("spacingType") == "extent":
            extent = [float(v) for v in feature.get("extent", [10, 10, 10])]
            spacing = [
                extent[i] / (counts[i] - 1) if counts[i] > 1 else 0.0 for i in range(3)
            ]
        directions = feature.get("directions") or []
        dir1 = _unit(
            tuple(float(v) for v in directions[0]) if len(directions) > 0 else (1, 0, 0),
            (1.0, 0.0, 0.0),
        )
        dir2 = _unit(
            tuple(float(v) for v in directions[1]) if len(directions) > 1 else (0, 1, 0),
            (0.0, 1.0, 0.0),
        )
        index = 0
        for iz in range(counts[2]):
            for iy in range(counts[1]):
                for ix in range(counts[0]):
                    if index not in suppressed and (ix, iy, iz) != (0, 0, 0):
                        copies.append(
                            translated(
                                shape,
                                ix * spacing[0] * dir1[0]
                                + iy * spacing[1] * dir2[0],
                                ix * spacing[0] * dir1[1]
                                + iy * spacing[1] * dir2[1],
                                ix * spacing[0] * dir1[2]
                                + iy * spacing[1] * dir2[2]
                                + iz * spacing[2],
                            )
                        )
                    index += 1
    elif pattern_type == "path":
        count = int(feature.get("count", 4))
        if count < 1 or count > 100:
            raise ValueError("path pattern count must be within 1-100")
        stations = _path_stations(
            feature.get("path", []),
            count,
            feature.get("spacingType", "spacing"),
            float(feature.get("pathSpacing", 10)),
            float(feature.get("pathExtent", 30)),
        )
        origin = stations[0][0]
        for i, (point, tangent) in enumerate(stations):
            if i == 0 or i in suppressed:
                continue
            copy = shape
            if feature.get("orientation", "tangent") == "tangent":
                dot = max(-1.0, min(1.0, tangent[0]))
                angle = math.degrees(math.acos(dot))
                if angle > 1e-9:
                    if angle > 180 - 1e-9:
                        axis = (0.0, 0.0, 1.0)
                    else:
                        axis = _unit(
                            (0.0, -tangent[2], tangent[1]), (0.0, 0.0, 1.0)
                        )
                    trsf = gp_Trsf()
                    trsf.SetRotation(
                        gp_Ax1(pnt(0, 0, 0), gp_Dir(*axis)), math.radians(angle)
                    )
                    copy = BRepBuilderAPI_Transform(copy, trsf, True).Shape()
            copies.append(
                translated(
                    copy,
                    point[0] - origin[0],
                    point[1] - origin[1],
                    point[2] - origin[2],
                )
            )
    else:
        count = int(feature.get("count", 4))
        total_angle = float(feature.get("totalAngle", 360))
        if count < 1 or count > 360:
            raise ValueError("circular pattern count must be within 1-360")
        step = total_angle / count if abs(total_angle) >= 360 else (
            total_angle / (count - 1) if count > 1 else 0
        )
        for i in range(1, count):
            if i not in suppressed:
                copies.append(rotated(shape, feature.get("axis", "z"), i * step))
    if not copies:
        raise ValueError("pattern produced no instances (check counts/suppression)")
    return fuse_all([shape, *copies])


def scale_body(shape, feature):
    factors = [positive(v, "scale factor") for v in feature.get("factors", [1, 1, 1])]
    origin = [float(v) for v in feature.get("origin", [0, 0, 0])]
    gtrsf = gp_GTrsf()
    gtrsf.SetValue(1, 1, factors[0])
    gtrsf.SetValue(2, 2, factors[1])
    gtrsf.SetValue(3, 3, factors[2])
    for row in range(3):
        gtrsf.SetValue(row + 1, 4, origin[row] * (1 - factors[row]))
    return BRepBuilderAPI_GTransform(shape, gtrsf, True).Shape()


def move_body(shape, feature):
    # Point-to-point (slice 31) wins over the raw translation.
    if feature.get("fromPoint") is not None and feature.get("toPoint") is not None:
        delta = [
            float(feature["toPoint"][i]) - float(feature["fromPoint"][i])
            for i in range(3)
        ]
    else:
        delta = [float(v) for v in feature.get("translation", [0, 0, 0])]
    moved = translated(shape, *delta)
    angle = float(feature.get("rotationAngle", 0))
    if angle:
        point = feature.get("rotationPoint", [0, 0, 0])
        moved = rotated(
            moved,
            feature.get("rotationAxis", "z"),
            angle,
            origin=tuple(float(v) for v in point),
        )
    return fuse_all([shape, moved]) if feature.get("copy") else moved


def combine_body(shape, feature):
    """Boolean combine vs a primitive tool body (slice 31);
    keepTool leaves the tool as a separate solid in a compound."""
    tool = primitive_tool(
        {
            "shape": feature.get("toolShape", "box"),
            "size": feature.get("toolSize", [10, 10, 10]),
            "origin": feature.get("toolOrigin", [0, 0, 0]),
        }
    )
    result = combine(shape, tool, feature.get("operation", "join"))
    if not feature.get("keepTool"):
        return result
    compound = TopoDS_Compound()
    builder = BRep_Builder()
    builder.MakeCompound(compound)
    builder.Add(compound, result)
    builder.Add(compound, tool)
    return compound


def align_body(shape, feature):
    """Translate so a bbox face/centre lands on the target (slice 31)."""
    axis_name = feature.get("axis", "z")
    if axis_name not in AXES:
        raise ValueError(f"unknown align axis: {axis_name}")
    axis_index = "xyz".index(axis_name)
    lo, hi = bbox(shape)
    face = feature.get("face", "min")
    if face == "min":
        current = lo[axis_index]
    elif face == "max":
        current = hi[axis_index]
    elif face == "centre":
        current = (lo[axis_index] + hi[axis_index]) / 2
    else:
        raise ValueError(f"unknown align face: {face}")
    delta = [0.0, 0.0, 0.0]
    delta[axis_index] = float(feature.get("target", 0)) - current
    return translated(shape, *delta)



def path_wire(path, label):
    points = [(float(x), float(y), float(z)) for x, y, z in path]
    if len(points) < 2:
        raise ValueError(f"{label} path needs at least two points")
    builder = BRepBuilderAPI_MakeWire()
    for start, end in zip(points, points[1:]):
        if start == end:
            raise ValueError(f"{label} path has a zero-length segment")
        builder.Add(BRepBuilderAPI_MakeEdge(pnt(*start), pnt(*end)).Edge())
    return builder.Wire(), points


def _shortest_arc(v, source, target):
    """Rotate v by the shortest arc taking unit source to unit target."""
    axis = vec_cross(source, target)
    sin = math.sqrt(sum(c * c for c in axis))
    cos = max(-1.0, min(1.0, sum(source[i] * target[i] for i in range(3))))
    if sin < 1e-12:
        if cos > 0:
            return v
        helper = (1.0, 0.0, 0.0) if abs(source[0]) < 0.9 else (0.0, 1.0, 0.0)
        return vec_rotate(v, vec_cross(source, helper), 180.0)
    return vec_rotate(
        v, tuple(c / sin for c in axis), math.degrees(math.atan2(sin, cos))
    )


def sweep_stations(points, profile_frame, orientation, twist_deg, scale_end):
    """Stations (point, x, y, normal, scale) for an oriented sweep.

    Mirrors resolveSweep in packages/client/src/lib/cad/solid-sweep.ts:
    perpendicular = parallel-transported frame, parallel = fixed world
    profile orientation, fixed-twist = per-segment shortest-arc frame;
    twist and scale are distributed by arc length. Interior vertices
    get one station per adjoining segment tangent.
    """
    _origin, profile_x, profile_y, profile_normal = profile_frame
    segments = []
    total = 0.0
    for start, end in zip(points, points[1:]):
        delta = vec_sub(end, start)
        seg_length = math.sqrt(sum(c * c for c in delta))
        segments.append((start, tuple(c / seg_length for c in delta), seg_length, total))
        total += seg_length
    stations = []
    transported_x = None
    transported_tangent = None
    for start, tangent, seg_length, arc_start in segments:
        steps = max(1, math.ceil(abs(twist_deg) * (seg_length / total) / 5.0))
        for step in range(steps + 1):
            local = step / steps
            fraction = (arc_start + seg_length * local) / total
            twist = twist_deg * fraction
            if orientation == "parallel":
                x_axis = vec_rotate(profile_x, tangent, twist)
                y_axis = vec_rotate(profile_y, tangent, twist)
                normal = vec_rotate(profile_normal, tangent, twist)
            elif orientation == "fixed-twist":
                base_x = _shortest_arc(profile_x, profile_normal, tangent)
                base_y = _shortest_arc(profile_y, profile_normal, tangent)
                x_axis = vec_rotate(base_x, tangent, twist)
                y_axis = vec_rotate(base_y, tangent, twist)
                normal = tangent
            else:  # perpendicular
                if transported_x is None:
                    transported_x = _shortest_arc(profile_x, profile_normal, tangent)
                elif step == 0:
                    transported_x = _shortest_arc(
                        transported_x, transported_tangent, tangent
                    )
                transported_tangent = tangent
                dot = sum(transported_x[i] * tangent[i] for i in range(3))
                base_x = vec_norm(
                    tuple(transported_x[i] - tangent[i] * dot for i in range(3)),
                    "sweep profile axis",
                )
                base_y = vec_cross(tangent, base_x)
                x_axis = vec_rotate(base_x, tangent, twist)
                y_axis = vec_rotate(base_y, tangent, twist)
                normal = tangent
            point = tuple(start[i] + tangent[i] * seg_length * local for i in range(3))
            stations.append(
                (point, x_axis, y_axis, normal, 1.0 + (scale_end - 1.0) * fraction)
            )
    return stations


def sweep_tool(feature, sketches, planes=None):
    spine, points = path_wire(feature.get("path", []), "sweep")
    sketch = sketch_of(feature, sketches)
    frame = sketch_frame(sketch, planes or {})
    origin = frame[0] if frame else (0.0, 0.0, 0.0)
    orientation = feature.get("orientation")
    twist_deg = float(feature.get("twistAngle") or 0)
    scale_end = 1.0 if feature.get("scaleEnd") is None else float(feature["scaleEnd"])
    if orientation is None and twist_deg == 0 and scale_end == 1:
        shift = tuple(points[0][i] - origin[i] for i in range(3))
        solids = []
        for face in profile_body(feature, sketches, planes):
            placed = translated(face, *shift) if any(shift) else face
            solids.append(BRepOffsetAPI_MakePipe(spine, placed).Shape())
        return fuse_all(solids)
    # Oriented / twisted / scaled sweep (parity §4): loft the profile
    # wire through the resolved stations.
    if orientation is None:
        orientation = "perpendicular"
    if orientation not in ("perpendicular", "parallel", "fixed-twist"):
        raise ValueError(f"unknown sweep orientation: {orientation}")
    if abs(twist_deg) > 3600:
        raise ValueError("sweep twist angle must be within ±3600 degrees")
    if scale_end <= 0 or scale_end > 100:
        raise ValueError("sweep scaleEnd must be within (0, 100]")
    profile_frame = frame or ((0.0, 0.0, 0.0), *BASE_FRAMES["XY"])
    _origin, frame_x, frame_y, frame_normal = profile_frame
    stations = sweep_stations(points, profile_frame, orientation, twist_deg, scale_end)
    solids = []
    for face in profile_body(feature, sketches, planes):
        wires = subshapes(face, TopAbs_WIRE)
        if len(wires) != 1:
            raise ValueError("oriented sweep needs a single-wire profile face")
        maker = BRepOffsetAPI_ThruSections(True, True, 1e-6)
        for point, x_axis, y_axis, normal, scale in stations:
            # Affine map: sketch-origin-relative profile coordinates
            # (u, v, w) land at point + scale*(u*x + v*y + w*normal).
            columns = [
                tuple(scale * c for c in x_axis),
                tuple(scale * c for c in y_axis),
                tuple(scale * c for c in normal),
            ]
            basis = (frame_x, frame_y, frame_normal)
            gtrsf = gp_GTrsf()
            for row in range(3):
                for col in range(3):
                    gtrsf.SetValue(
                        row + 1,
                        col + 1,
                        sum(columns[k][row] * basis[k][col] for k in range(3)),
                    )
                gtrsf.SetValue(
                    row + 1,
                    4,
                    point[row]
                    - sum(
                        sum(columns[k][row] * basis[k][col] for k in range(3))
                        * origin[col]
                        for col in range(3)
                    ),
                )
            placed = BRepBuilderAPI_GTransform(wires[0], gtrsf, True).Shape()
            maker.AddWire(as_wire(placed))
        maker.Build()
        if not maker.IsDone():
            raise ValueError("sweep failed: profile may self-intersect along the path")
        solids.append(maker.Shape())
    return fuse_all(solids)


def sketch_wire_at(sketch, z, scale, offset=(0.0, 0.0)):
    """Closed profile wire(s) of a sketch, scaled about origin, at
    height z, profile origin shifted by offset in XY."""
    wires = []
    builder = BRepBuilderAPI_MakeWire()
    has_wire = False
    for e in profile_entities(sketch.get("entities", [])):
        kind = e.get("type")
        if kind == "line":
            builder.Add(
                BRepBuilderAPI_MakeEdge(
                    pnt(e["x1"] * scale + offset[0], e["y1"] * scale + offset[1], z),
                    pnt(e["x2"] * scale + offset[0], e["y2"] * scale + offset[1], z),
                ).Edge()
            )
            has_wire = True
        elif kind == "arc":
            arc = GC_MakeArcOfCircle(
                pnt(e["x1"] * scale + offset[0], e["y1"] * scale + offset[1], z),
                pnt(e["xm"] * scale + offset[0], e["ym"] * scale + offset[1], z),
                pnt(e["x2"] * scale + offset[0], e["y2"] * scale + offset[1], z),
            ).Value()
            builder.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
            has_wire = True
        elif kind == "circle":
            axis = gp_Ax2(
                pnt(e["cx"] * scale + offset[0], e["cy"] * scale + offset[1], z),
                gp_Dir(0, 0, 1),
            )
            circ = gp_Circ(axis, float(e["r"]) * scale)
            wires.append(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(circ).Edge()).Wire())
        else:
            raise ValueError(f"unknown sketch entity type: {kind}")
    if has_wire:
        wires.append(builder.Wire())
    if not wires:
        raise ValueError("loft section sketch has no closed profile")
    return wires


def _point_at_z(points, z):
    """Polyline point interpolated at height z (clamped to the ends)."""
    first, last = points[0], points[-1]
    if len(points) == 1:
        return first
    ascending = last[2] >= first[2]
    if (z <= first[2]) if ascending else (z >= first[2]):
        return first
    if (z >= last[2]) if ascending else (z <= last[2]):
        return last
    for a, b in zip(points, points[1:]):
        if (z - a[2]) * (z - b[2]) <= 0 and a[2] != b[2]:
            t = (z - a[2]) / (b[2] - a[2])
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z)
    return last


def loft_stations(feature):
    """Resolved loft stations (parity §4 guide rails / centreline /
    end conditions), mirroring lib/cad/solid-loft.ts resolveLoft:
    centreline carries the profile origin, guide rails scale the
    profile by their centreline distance relative to the first
    section (averaged), rail/centreline vertices between same-sketch
    sections become intermediate stations, and tangent/smooth end
    conditions add ghost stations just inside the end profiles."""
    sections = feature.get("sections", [])
    if len(sections) < 2:
        raise ValueError("loft needs at least two sections")
    secs = [
        {
            "sketchId": section.get("sketchId"),
            "z": float(section.get("z", 0)),
            "scale": positive(section.get("scale", 1), "loft section scale"),
        }
        for section in sections
    ]
    centreline = [
        tuple(float(v) for v in point) for point in feature.get("centreline") or []
    ]
    if len(centreline) < 2:
        centreline = []
    rails = []
    for rail in (feature.get("guideRails") or [])[:16]:
        points = [tuple(float(v) for v in point) for point in rail.get("points") or []]
        if len(points) >= 2:
            rails.append(points)

    def centre_at(z):
        if not centreline:
            return (0.0, 0.0)
        point = _point_at_z(centreline, z)
        return (point[0], point[1])

    z_first = secs[0]["z"]
    rail_base = []
    for rail in rails:
        point, centre = _point_at_z(rail, z_first), centre_at(z_first)
        rail_base.append(math.hypot(point[0] - centre[0], point[1] - centre[1]))

    def rail_factor_at(z):
        factors = []
        for rail, base in zip(rails, rail_base):
            if base < 1e-9:
                continue
            point, centre = _point_at_z(rail, z), centre_at(z)
            factors.append(math.hypot(point[0] - centre[0], point[1] - centre[1]) / base)
        return sum(factors) / len(factors) if factors else 1.0

    def base_scale_at(z):
        for a, b in zip(secs, secs[1:]):
            if (z - a["z"]) * (z - b["z"]) <= 0 and a["z"] != b["z"]:
                return a["scale"] + (b["scale"] - a["scale"]) * (z - a["z"]) / (b["z"] - a["z"])
        return secs[0]["scale"] if z < z_first else secs[-1]["scale"]

    def station_at(sketch_id, z):
        return {
            "sketchId": sketch_id,
            "z": z,
            "scale": base_scale_at(z) * rail_factor_at(z),
            "offset": centre_at(z),
        }

    resolved = [station_at(sec["sketchId"], sec["z"]) for sec in secs]

    def ghosts(condition, magnitude, end):
        if condition not in ("tangent", "smooth") or len(end) < 2:
            return []
        magnitude = float(magnitude or 1)
        if magnitude <= 0 or magnitude > 10:
            magnitude = 1.0
        a, b = end[0], end[1]
        dz = b["z"] - a["z"]
        if dz == 0:
            return []

        def value(pick, z):
            if condition == "smooth" and len(end) >= 3:
                c = end[2]

                def lagrange(s, o1, o2):
                    denom = (s["z"] - o1["z"]) * (s["z"] - o2["z"]) or 1
                    return (z - o1["z"]) * (z - o2["z"]) / denom

                quad = (
                    pick(a) * lagrange(a, b, c)
                    + pick(b) * lagrange(b, a, c)
                    + pick(c) * lagrange(c, a, b)
                )
                return pick(a) + magnitude * (quad - pick(a))
            return pick(a) + magnitude * (pick(b) - pick(a)) * (z - a["z"]) / dz

        count = 2 if condition == "smooth" and len(end) >= 3 else 1
        out = []
        for k in range(1, count + 1):
            z = a["z"] + dz * 0.1 * k
            out.append(
                {
                    "sketchId": a["sketchId"],
                    "z": z,
                    "scale": max(value(lambda s: s["scale"], z), 1e-6),
                    "offset": (
                        value(lambda s: s["offset"][0], z),
                        value(lambda s: s["offset"][1], z),
                    ),
                }
            )
        return out

    stations = [resolved[0]]
    stations += ghosts(
        feature.get("startCondition"), feature.get("startMagnitude"), resolved[:3]
    )
    end_ghosts = ghosts(
        feature.get("endCondition"), feature.get("endMagnitude"), resolved[-3:][::-1]
    )[::-1]
    for i, (a, b) in enumerate(zip(secs, secs[1:])):
        if a["sketchId"] == b["sketchId"] and a["z"] != b["z"]:
            lo, hi = min(a["z"], b["z"]), max(a["z"], b["z"])
            vertex_z = sorted(
                {
                    point[2]
                    for points in rails + [centreline]
                    for point in points
                    if lo < point[2] < hi
                },
                reverse=a["z"] > b["z"],
            )
            stations += [station_at(a["sketchId"], z) for z in vertex_z]
        if i + 2 == len(secs):
            stations += end_ghosts
        stations.append(resolved[i + 1])
    return stations


def loft_tool(feature, sketches):
    stations = loft_stations(feature)
    # One ThruSections per profile wire index (multi-profile sketches loft
    # each closed loop and fuse the results).
    per_section = []
    for station in stations:
        sketch = sketches.get(station["sketchId"])
        if sketch is None:
            raise ValueError(f"{feature.get('name')} references a missing sketch")
        per_section.append(
            sketch_wire_at(sketch, station["z"], station["scale"], station["offset"])
        )
    count = min(len(wires) for wires in per_section)
    solids = []
    for index in range(count):
        maker = BRepOffsetAPI_ThruSections(True, bool(feature.get("ruled")), 1e-6)
        for wires in per_section:
            maker.AddWire(as_wire(wires[index]))
        maker.Build()
        if not maker.IsDone():
            raise ValueError("loft failed: sections may be incompatible")
        solids.append(maker.Shape())
    return fuse_all(solids)


def coil_tool(feature):
    radius = positive(feature.get("radius", 15), "coil radius")
    end_radius = float(feature.get("endRadius", radius))
    if end_radius <= 0:
        raise ValueError("coil end radius must be positive")
    height = positive(feature.get("height", 30), "coil height")
    revolutions = positive(feature.get("revolutions", 3), "coil revolutions")
    if revolutions > 200:
        raise ValueError("coil revolutions must be within 200")
    section = positive(feature.get("sectionDiameter", 4), "coil section diameter")
    ox, oy, oz = (float(v) for v in feature.get("origin", [0, 0, 0]))
    sign = -1.0 if feature.get("handedness") == "left" else 1.0

    def helix_point(t):
        angle = sign * 2 * math.pi * revolutions * t
        r = radius + (end_radius - radius) * t
        return pnt(ox + r * math.cos(angle), oy + r * math.sin(angle), oz + height * t)

    segments = max(8, int(math.ceil(revolutions * 8)))
    builder = BRepBuilderAPI_MakeWire()
    for i in range(segments):
        arc = GC_MakeArcOfCircle(
            helix_point(i / segments),
            helix_point((i + 0.5) / segments),
            helix_point((i + 1) / segments),
        ).Value()
        builder.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
    spine = builder.Wire()
    # Section face at the helix start, normal along the start tangent.
    tangent = gp_Dir(0, sign * 2 * math.pi * revolutions * radius, height)
    centre = pnt(ox + radius, oy, oz)
    if feature.get("sectionShape") == "square":
        # Radial (u) and binormal-ish (v) basis in the section plane.
        tx, ty, tz = tangent.X(), tangent.Y(), tangent.Z()
        ux, uy, uz = 1.0, 0.0, 0.0
        vx, vy, vz = ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux
        norm = math.sqrt(vx * vx + vy * vy + vz * vz)
        vx, vy, vz = vx / norm, vy / norm, vz / norm
        half = section / 2
        corners = [
            pnt(
                centre.X() + half * (su * ux + sv * vx),
                centre.Y() + half * (su * uy + sv * vy),
                centre.Z() + half * (su * uz + sv * vz),
            )
            for su, sv in ((1, 1), (-1, 1), (-1, -1), (1, -1))
        ]
        wire_builder = BRepBuilderAPI_MakeWire()
        for i in range(4):
            wire_builder.Add(
                BRepBuilderAPI_MakeEdge(corners[i], corners[(i + 1) % 4]).Edge()
            )
        face = BRepBuilderAPI_MakeFace(wire_builder.Wire(), True).Face()
    else:
        circ = gp_Circ(gp_Ax2(centre, tangent), section / 2)
        wire = BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(circ).Edge()).Wire()
        face = BRepBuilderAPI_MakeFace(wire, True).Face()
    return BRepOffsetAPI_MakePipe(spine, face).Shape()


def pipe_tool(feature):
    spine, points = path_wire(feature.get("path", []), "pipe")
    diameter = positive(feature.get("diameter", 10), "pipe diameter")
    start, nxt = points[0], points[1]
    direction = gp_Dir(nxt[0] - start[0], nxt[1] - start[1], nxt[2] - start[2])

    def tube(d):
        circ = gp_Circ(gp_Ax2(pnt(*start), direction), d / 2)
        wire = BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(circ).Edge()).Wire()
        face = BRepBuilderAPI_MakeFace(wire, True).Face()
        return BRepOffsetAPI_MakePipe(spine, face).Shape()

    body = tube(diameter)
    wall = float(feature.get("hollowThickness", 0))
    if wall:
        if wall <= 0 or wall * 2 >= diameter:
            raise ValueError("pipe hollow thickness must be under half the diameter")
        body = BRepAlgoAPI_Cut(body, tube(diameter - 2 * wall)).Shape()
    return body


def split_body(shape, feature):
    plane = feature.get("plane", "XY")
    offset = float(feature.get("offset", 0))
    keep = feature.get("keep", "both")
    if keep not in ("positive", "negative", "both"):
        raise ValueError(f"unknown split keep mode: {keep}")
    normal = PLANES[plane]
    point = tuple(offset * c for c in normal)
    return split_shape_by_plane(shape, point, normal, keep)


def trim_surface_body(shape, feature, sketches, planes=None):
    """Trim a sheet by plane/face/curve/sketch tool (§5). keepSide
    inside keeps the tool interior (negative side of the plane
    normal / inside the loop), outside the rest, both splits."""
    tool = feature.get("tool")
    keep_side = feature.get("keepSide", "inside")
    if tool in ("plane", "face") or feature.get("planePoint"):
        point = tuple(float(c) for c in feature.get("planePoint", [0, 0, 0]))
        normal = tuple(float(c) for c in feature.get("planeNormal", [1, 0, 0]))
        keep = {"inside": "negative", "outside": "positive", "both": "both"}.get(keep_side)
        if keep is None:
            raise ValueError(f"unknown trim keepSide: {keep_side}")
        return split_shape_by_plane(shape, point, normal, keep)
    if tool == "curve" and feature.get("curve"):
        tool_face = face_from_points(feature["curve"])
    elif tool == "sketch":
        faces = profile_body(feature, sketches, planes)
        if not faces:
            raise ValueError("trim sketch has no profile face")
        tool_face = faces[0]
        z = float(feature.get("z", 0))
        if z:
            tool_face = translated(tool_face, 0, 0, z)
    else:
        return split_body(shape, {**feature, "keep": feature.get("keep", "positive")})
    if keep_side == "inside":
        result = BRepAlgoAPI_Common(shape, tool_face).Shape()
    elif keep_side == "outside":
        result = BRepAlgoAPI_Cut(shape, tool_face).Shape()
    elif keep_side == "both":
        splitter = BRepAlgoAPI_Splitter()
        arguments = List_TopoDS_Shape()
        arguments.Append(shape)
        tools = List_TopoDS_Shape()
        tools.Append(tool_face)
        splitter.SetArguments(arguments)
        splitter.SetTools(tools)
        splitter.Build()
        if not splitter.IsDone():
            raise ValueError("trim split failed")
        result = splitter.Shape()
    else:
        raise ValueError(f"unknown trim keepSide: {keep_side}")
    if not subshapes(result, TopAbs_FACE):
        raise ValueError("trim tool misses the body")
    return result

def surface_extrude_tool(feature, sketches, planes):
    depth = float(feature.get("depth", 10))
    if depth == 0:
        raise ValueError("surface extrude depth must be non-zero")
    wires, frame = profile_wires(feature, sketches, planes)
    normal = frame[3] if frame else (0.0, 0.0, 1.0)
    vector = gp_Vec(*(component * depth for component in normal))
    return fuse_all([BRepPrimAPI_MakePrism(wire, vector).Shape() for wire in wires])


def surface_revolve_tool(feature, sketches, planes):
    angle = float(feature.get("angle", 360))
    if angle == 0 or abs(angle) > 360:
        raise ValueError("surface revolve angle must be within ±360 degrees")
    wires, frame = profile_wires(feature, sketches, planes)
    if frame is not None:
        origin = frame[0]
        direction = frame[1] if feature.get("axis", "y") == "x" else frame[2]
    else:
        origin, direction = (0.0, 0.0, 0.0), AXES[feature.get("axis", "y")]
    axis = gp_Ax1(pnt(*origin), gp_Dir(*direction))
    return fuse_all(
        [BRepPrimAPI_MakeRevol(wire, axis, math.radians(angle)).Shape() for wire in wires]
    )


def surface_loft_tool(feature, sketches):
    sections = feature.get("sections", [])
    if len(sections) < 2:
        raise ValueError("surface loft needs at least two sections")
    per_section = []
    for section in sections:
        sketch = sketches.get(section.get("sketchId"))
        if sketch is None:
            raise ValueError(f"{feature.get('name')} references a missing sketch")
        scale = positive(section.get("scale", 1), "surface loft section scale")
        per_section.append(sketch_wire_at(sketch, float(section.get("z", 0)), scale))
    count = min(len(wires) for wires in per_section)
    sheets = []
    for index in range(count):
        maker = BRepOffsetAPI_ThruSections(False, bool(feature.get("ruled")), 1e-6)
        for wires in per_section:
            maker.AddWire(as_wire(wires[index]))
        maker.Build()
        if not maker.IsDone():
            raise ValueError("surface loft failed: sections may be incompatible")
        sheets.append(maker.Shape())
    return fuse_all(sheets)


def patch_tool(feature, sketches, planes):
    z = float(feature.get("z", 0))
    boundary_points = feature.get("boundary") or []
    if boundary_points:
        # Boundary-loop patch (§5): planar face, domed by guide points /
        # guide curves via a loft to a shrunk crown at the guide height.
        # Edge conditions set crown scale: g0 steep, g2 flatter.
        guides = feature.get("guidePoints") or []
        guide_curves = feature.get("guides") or []
        guide_z = [float(g[2]) for g in guides] + [
            float(point[2]) for curve in guide_curves for point in curve
        ]
        if not guide_z or max(guide_z) == z:
            return face_from_points(boundary_points)
        conditions = feature.get("edgeConditions") or []
        # g2 (curvature-continuous) edges leave the boundary flatter:
        # same crown footprint, half the rise, so area sits between
        # the planar patch and the steep g0 dome.
        crown_scale = 0.25
        rise = max(guide_z) - z
        crown_z = z + rise * (0.5 if conditions and all(c == "g2" for c in conditions) else 1)
        centre = tuple(
            sum(float(point[i]) for point in boundary_points) / len(boundary_points)
            for i in range(3)
        )
        crown = [
            tuple(
                centre[i] + (float(point[i]) - centre[i]) * crown_scale
                if i < 2
                else crown_z
                for i in range(3)
            )
            for point in boundary_points
        ]
        dome = loft_wires(
            [wire_from_points(boundary_points), wire_from_points(crown)], ruled=False
        )
        return compound_of([dome, face_from_points(crown)])
    guides = feature.get("guidePoints") or []
    if guides:
        # Guide-point patch (§5): ruled loft from the boundary wire to a
        # shrunk copy at the highest guide point — a domed patch that
        # passes through the guide section. Edge condition is recorded
        # intent (tangent/curvature solving stays annotated partial).
        sketch = sketch_of(feature, sketches)
        top = max(float(g[2]) for g in guides)
        if top == z:
            raise ValueError("patch guide points must rise above the boundary plane")
        sheets = []
        boundary = sketch_wire_at(sketch, z, 1)
        crown = sketch_wire_at(sketch, top, 0.25)
        for index in range(min(len(boundary), len(crown))):
            maker = BRepOffsetAPI_ThruSections(False, False, 1e-6)
            maker.AddWire(as_wire(boundary[index]))
            maker.AddWire(as_wire(crown[index]))
            maker.Build()
            if not maker.IsDone():
                raise ValueError("guide-point patch loft failed")
            sheets.append(maker.Shape())
        return fuse_all(sheets)
    faces = profile_body(feature, sketches, planes)
    if z:
        faces = [translated(face, 0, 0, z) for face in faces]
    return fuse_all(faces)


def surface_sweep_tool(feature, sketches, planes):
    """Profile wire swept along a path as a sheet (§5); guide rails
    scale the end profile via a two-section pipe approximation: when
    railScale != 1 the sheet is the ruled loft of start/end profiles
    placed along the path direction."""
    if feature.get("profile"):
        # Profile polyline swept along path; a rail redefines the end
        # profile point-for-point (widening rails make trapezoids).
        profile = [tuple(float(c) for c in point) for point in feature["profile"]]
        path = [tuple(float(c) for c in point) for point in feature.get("path", [])]
        if len(path) < 2:
            raise ValueError("surface sweep needs a path")
        shift = tuple(path[-1][i] - path[0][i] for i in range(3))
        end_profile = [tuple(point[i] + shift[i] for i in range(3)) for point in profile]
        rails = feature.get("rails") or []
        if rails and len(rails[0]) >= 2:
            # Rail end replaces the corresponding profile end point.
            end_profile[-1] = tuple(float(c) for c in rails[0][-1])
        return loft_wires(
            [wire_from_points(profile, close=False), wire_from_points(end_profile, close=False)]
        )
    spine, points = path_wire(feature.get("path", []), "surface sweep")
    wires, frame = profile_wires(feature, sketches, planes)
    origin = frame[0] if frame else (0.0, 0.0, 0.0)
    shift = tuple(points[0][i] - origin[i] for i in range(3))
    rail_scale = positive(feature.get("railScale", 1), "guide rail scale")
    sheets = []
    for wire in wires:
        placed = translated(wire, *shift) if any(shift) else wire
        if abs(rail_scale - 1) < 1e-12:
            sheets.append(BRepOffsetAPI_MakePipe(spine, placed).Shape())
        else:
            end_shift = tuple(points[-1][i] - origin[i] for i in range(3))
            scaled = scale_body(
                wire,
                {"factors": [rail_scale] * 3, "origin": list(origin)},
            )
            end_wire = translated(scaled, *end_shift)
            maker = BRepOffsetAPI_ThruSections(False, True, 1e-6)
            maker.AddWire(as_wire(placed))
            maker.AddWire(as_wire(end_wire))
            maker.Build()
            if not maker.IsDone():
                raise ValueError("guided surface sweep failed")
            sheets.append(maker.Shape())
    return fuse_all(sheets)


def ruled_surface_tool(feature, sketches):
    if feature.get("edgeA") and feature.get("edgeB"):
        edge_a = [tuple(float(c) for c in point) for point in feature["edgeA"]]
        edge_b = [tuple(float(c) for c in point) for point in feature["edgeB"]]
        direction = feature.get("directionType", "normal")
        if direction == "sweep":
            lift = feature.get("direction") or [0, 0, 1]
            distance = float(feature.get("distance", 0))
            edge_b = [
                tuple(point[i] + float(lift[i]) * distance for i in range(3))
                for point in edge_b
            ]
        elif direction == "tangent":
            # Correspondence shift: parameterisation of edge B slides
            # along its tangent, so endpoints correspond to interior
            # points of A and the ruled sheet narrows (area drops).
            # A pure shear would preserve area, so contract B toward
            # its centre by the shift fraction.
            shift = max(0.0, min(0.9, float(feature.get("tangentShift", 0))))
            if len(edge_b) >= 2 and shift:
                centre = tuple(
                    sum(point[i] for point in edge_b) / len(edge_b) for i in range(3)
                )
                edge_b = [
                    tuple(centre[i] + (point[i] - centre[i]) * (1 - shift) for i in range(3))
                    for point in edge_b
                ]
        return loft_wires(
            [wire_from_points(edge_a, close=False), wire_from_points(edge_b, close=False)]
        )
    sections = feature.get("sections", [])
    if len(sections) != 2:
        raise ValueError("ruled surface needs exactly two sections")
    direction = feature.get("directionType", "normal")
    adjusted = [dict(s) for s in sections]
    if direction == "tangent":
        adjusted[1]["scale"] = float(adjusted[1].get("scale", 1)) * 1.0
    return surface_loft_tool({**feature, "sections": adjusted, "ruled": True}, sketches)


def extend_surface_body(shape, feature):
    distance = float(feature.get("distance", 0))
    (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
    edge = feature.get("edge")
    if edge in ("east", "west", "north", "south"):
        # One-edge extension: grow only that side, opposite edge fixed.
        to_point = feature.get("toPoint")
        if edge == "east":
            target = float(to_point[0]) if to_point else xmax + distance
            factor = (target - xmin) / max(1e-9, xmax - xmin)
            return scale_body(shape, {"factors": [factor, 1, 1], "origin": [xmin, 0, 0]})
        if edge == "west":
            target = float(to_point[0]) if to_point else xmin - distance
            factor = (xmax - target) / max(1e-9, xmax - xmin)
            return scale_body(shape, {"factors": [factor, 1, 1], "origin": [xmax, 0, 0]})
        if edge == "north":
            target = float(to_point[1]) if to_point else ymax + distance
            factor = (target - ymin) / max(1e-9, ymax - ymin)
            return scale_body(shape, {"factors": [1, factor, 1], "origin": [0, ymin, 0]})
        target = float(to_point[1]) if to_point else ymin - distance
        factor = (ymax - target) / max(1e-9, ymax - ymin)
        return scale_body(shape, {"factors": [1, factor, 1], "origin": [0, ymax, 0]})
    if distance == 0:
        raise ValueError("extend distance must be non-zero")
    centre = [(xmin + xmax) / 2, (ymin + ymax) / 2, (zmin + zmax) / 2]
    span = max(xmax - xmin, ymax - ymin, zmax - zmin)
    if span <= 0:
        raise ValueError("extend: body has no extent")
    # Natural extension grows the boundary outward; linear keeps the
    # same growth but is recorded for downstream consumers. Planar
    # sheets scale in-plane; the factor derives from distance/span.
    factor = max(0.01, 1 + 2 * distance / span)
    return scale_body(shape, {"factors": [factor, factor, 1], "origin": centre})


def offset_surface_body(shape, feature):
    distance = float(feature.get("distance", 1))
    if distance == 0:
        raise ValueError("offset surface distance must be non-zero")
    signed = -distance if feature.get("flip") else distance
    maker = BRepOffsetAPI_MakeOffsetShape()
    maker.PerformByJoin(shape, signed, 1e-6)
    if not maker.IsDone():
        raise ValueError("offset surface failed for this body and distance")
    return maker.Shape()


def stitch_body(shape, feature):
    tolerance = positive(feature.get("tolerance", 1e-6), "stitch tolerance")
    sewing = BRepBuilderAPI_Sewing(tolerance)
    faces = subshapes(shape, TopAbs_FACE)
    if not faces:
        raise ValueError("stitch: body has no faces")
    for face in faces:
        sewing.Add(face)
    sewing.Perform()
    sewed = sewing.SewedShape()
    # A closed sewed shell becomes a solid (boundary fill).
    for shell in subshapes(sewed, TopAbs_SHELL):
        try:
            solid = BRepBuilderAPI_MakeSolid(TopoDS.Shell(shell)).Solid()
        except Exception:
            continue
        props = GProp_GProps()
        BRepGProp.VolumeProperties_s(solid, props)
        if abs(props.Mass()) > 1e-9:
            return solid.Reversed() if props.Mass() < 0 else solid
    return sewed


def unstitch_body(shape):
    builder = BRep_Builder()
    compound = TopoDS.Compound()
    builder.MakeCompound(compound)
    faces = subshapes(shape, TopAbs_FACE)
    if not faces:
        raise ValueError("unstitch: body has no faces")
    for face in faces:
        builder.Add(compound, face)
    return compound


def thicken_sheet(sheet, thickness, side):
    """Sheet -> solid. Positive thickness follows the sheet normal."""
    positive(thickness, "thicken thickness")
    if side == "both":
        return fuse_all(
            [
                thicken_sheet(sheet, thickness / 2, "outside"),
                thicken_sheet(sheet, thickness / 2, "inside"),
            ]
        )
    signed = thickness if side == "outside" else -thickness
    if side not in ("outside", "inside"):
        raise ValueError(f"unknown thicken side: {side}")
    maker = BRepOffsetAPI_MakeThickSolid()
    maker.MakeThickSolidBySimple(sheet, signed)
    if not maker.IsDone():
        raise ValueError("thicken failed for this sheet and thickness")
    solid = maker.Shape()
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(solid, props)
    if abs(props.Mass()) < 1e-12:
        raise ValueError("thicken produced no volume (body is already solid?)")
    return solid.Reversed() if props.Mass() < 0 else solid


def rib_tool(feature, sketches, planes):
    thickness = positive(feature.get("thickness", 2), "rib thickness")
    depth = float(feature.get("depth", 10))
    if depth == 0:
        raise ValueError("rib depth must be non-zero")
    wires, frame = profile_wires(feature, sketches, planes)
    normal = frame[3] if frame else (0.0, 0.0, 1.0)
    vector = gp_Vec(*(component * depth for component in normal))
    sheet = fuse_all([BRepPrimAPI_MakePrism(wire, vector).Shape() for wire in wires])
    return thicken_sheet(sheet, thickness, "both")


def emboss_tool(shape, feature, sketches):
    """Emboss/deboss (parity section 4): profile in tangent-plane
    coordinates (x circumferential, y axial) projected radially onto
    a cylindrical face. The tool is the profile lofted along the
    radial direction (taper narrows it away from the face), clipped
    to the annular shell radius..radius+depth (emboss) or
    radius-depth..radius (deboss), so the far face conforms to the
    cylinder. Mirrors resolveEmboss in lib/cad/solid-emboss.ts."""
    sketch = sketch_of(feature, sketches)
    mode = feature.get("mode", "emboss")
    if mode not in ("emboss", "deboss"):
        raise ValueError(f"unknown emboss mode: {mode}")
    depth = positive(feature.get("depth", 2), "emboss depth")
    taper = float(feature.get("taperAngle", 0))
    if abs(taper) > 45:
        raise ValueError("emboss taper angle must be within ±45 degrees")
    cylinder = feature.get("cylinder") or {}
    host = sketch.get("host") or {}
    if not cylinder and host.get("kind") == "tangent-cylinder":
        cylinder = host
    if not cylinder:
        raise ValueError(
            "emboss needs a cylinder (feature cylinder or tangent-cylinder sketch host)"
        )
    centre = cylinder.get("centre") or [0, 0]
    cx, cy = float(centre[0]), float(centre[1])
    radius = positive(cylinder.get("radius", 10), "emboss cylinder radius")
    if mode == "deboss" and depth >= radius:
        raise ValueError("deboss depth must be less than the cylinder radius")
    angle = math.radians(float(cylinder.get("angleDeg", 0)))
    normal = (math.cos(angle), math.sin(angle), 0.0)
    x_axis = (-math.sin(angle), math.cos(angle), 0.0)
    wires = sketch_wires(sketch.get("entities", []))
    # Profile extents in tangent-plane coordinates drive taper scale
    # and the radial over-travel that keeps booleans off coincident
    # faces (sagitta of the widest profile point plus margin).
    boxes = [bbox(wire) for wire in wires]
    xmin = min(box[0][0] for box in boxes)
    xmax = max(box[1][0] for box in boxes)
    ymin = min(box[0][1] for box in boxes)
    ymax = max(box[1][1] for box in boxes)
    width, height = xmax - xmin, ymax - ymin
    if width <= 0 or height <= 0:
        raise ValueError("emboss profile has no area")
    taper_offset = depth * math.tan(math.radians(taper))
    if 2 * taper_offset >= min(width, height):
        raise ValueError("emboss taper narrows the profile to nothing")
    extra = math.hypot(radius, max(abs(xmin), abs(xmax))) - radius + 1.0
    # Signed radial distance from the face, outward positive. The
    # loft spans past both shell boundaries; taper scale is a
    # function of distance into the raised/engraved region.
    if mode == "emboss":
        stations = [-extra, depth + extra]
        inner_radius, outer_radius = radius, radius + depth
    else:
        stations = [-(depth + extra), extra]
        inner_radius, outer_radius = radius - depth, radius

    def section(wire, t):
        into = t if mode == "emboss" else -t
        # Radial projection: circumferential coordinates scale with
        # radius about the tangent point (x=0) so profile edges stay
        # at constant angle about the cylinder axis (side walls are
        # planes through the axis); taper narrows about the profile
        # centre before that projection.
        radial = (radius + t) / radius
        taper_sx = 1 - 2 * math.tan(math.radians(taper)) * into / width
        sx = radial * taper_sx
        sy = 1 - 2 * math.tan(math.radians(taper)) * into / height
        if sx <= 0 or sy <= 0:
            raise ValueError("emboss taper narrows the profile to nothing")
        gtrsf = gp_GTrsf()
        gtrsf.SetValue(1, 1, sx)
        gtrsf.SetValue(2, 2, sy)
        gtrsf.SetValue(1, 4, (xmin + xmax) / 2 * (1 - taper_sx) * radial)
        gtrsf.SetValue(2, 4, (ymin + ymax) / 2 * (1 - sy))
        scaled = BRepBuilderAPI_GTransform(wire, gtrsf, True).Shape()
        origin = (
            cx + (radius + t) * normal[0],
            cy + (radius + t) * normal[1],
            0.0,
        )
        return on_frame(scaled, (origin, x_axis, (0.0, 0.0, 1.0), normal))

    solids = []
    for wire in wires:
        maker = BRepOffsetAPI_ThruSections(True, True, 1e-6)
        for t in stations:
            maker.AddWire(as_wire(section(wire, t)))
        maker.Build()
        if not maker.IsDone():
            raise ValueError("emboss loft failed: profile may be incompatible")
        solids.append(maker.Shape())
    prism = fuse_all(solids)
    (_, _, zmin), (_, _, zmax) = bbox(shape)
    shell = BRepAlgoAPI_Cut(
        cylinder_tool(cx, cy, zmin, outer_radius, zmax - zmin),
        cylinder_tool(cx, cy, zmin - 1, inner_radius, zmax - zmin + 2),
    ).Shape()
    tool = BRepAlgoAPI_Common(prism, shell).Shape()
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(tool, props)
    if abs(props.Mass()) < 1e-9:
        raise ValueError("emboss profile misses the cylindrical face")
    return tool


def offset_face_body(shape, face_name, distance):
    if distance == 0:
        raise ValueError("offset face distance must be non-zero")
    (_, _, zmin), (_, _, zmax) = bbox(shape)
    face_z = zmax if face_name == "top" else zmin
    outward = 1.0 if face_name == "top" else -1.0
    faces = planar_faces_at(shape, face_z)
    if not faces:
        raise ValueError(f"offset face: no planar {face_name} face on the body")
    tool = fuse_all(
        [BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, outward * distance)).Shape() for face in faces]
    )
    return BRepAlgoAPI_Fuse(shape, tool).Shape() if distance > 0 else BRepAlgoAPI_Cut(
        shape, tool
    ).Shape()


def split_face_body(shape, feature):
    plane = feature.get("plane", "XY")
    offset = float(feature.get("offset", 0))
    normal = PLANES[plane]
    (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
    span = max(xmax - xmin, ymax - ymin, zmax - zmin, 1.0) * 2 + 10
    face = BRepBuilderAPI_MakeFace(
        gp_Pln(pnt(*(offset * c for c in normal)), gp_Dir(*normal)), -span, span, -span, span
    ).Face()
    splitter = BRepAlgoAPI_Splitter()
    arguments = List_TopoDS_Shape()
    arguments.Append(shape)
    tools = List_TopoDS_Shape()
    tools.Append(face)
    splitter.SetArguments(arguments)
    splitter.SetTools(tools)
    splitter.Build()
    result = splitter.Shape()
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(result, props)
    if abs(props.Mass()) < 1e-9:
        raise ValueError("split face plane misses the body")
    return result


# --- Sheet metal (parity §7) -------------------------------------------
# Folded geometry definitions shared with packages/client/src/lib/cad/sheet-metal.ts:
# base flange occupies z in [zmin, zmin+thickness]; an edge flange bends
# about an inside radius r with the bend centre r above the base top and
# (r + thickness) inside the base edge (bend position "inside").

SHEET_RULE_DEFAULTS = {"thickness": 2.0, "bendRadius": 2.0, "kFactor": 0.44, "reliefWidth": 0.0}
HEM_ANGLES = {"closed": 180.0, "open": 180.0, "teardrop": 225.0, "rolled": 270.0}


def sheet_rule(design):
    rule = dict(SHEET_RULE_DEFAULTS)
    if design:
        rule.update(design.get("sheetMetalRule") or {})
    return rule


def sheet_value(feature, rule, key):
    value = feature.get(key)
    return float(rule[key] if value is None else value)


def flange_tool(feature, sketches, planes, rule):
    thickness = positive(sheet_value(feature, rule, "thickness"), "flange thickness")
    solids = [
        BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, thickness)).Shape()
        for face in profile_body(feature, sketches, planes)
    ]
    return fuse_all(solids)


def sheet_edge_frame(shape, edge):
    """(outward, along, base corner at span start, span, edge coord)."""
    (xmin, ymin, _), (xmax, ymax, _) = bbox(shape)
    if edge == "north":
        return (0.0, 1.0, 0.0), (1.0, 0.0, 0.0), (xmin, ymax), xmax - xmin
    if edge == "south":
        return (0.0, -1.0, 0.0), (-1.0, 0.0, 0.0), (xmax, ymin), xmax - xmin
    if edge == "east":
        return (1.0, 0.0, 0.0), (0.0, -1.0, 0.0), (xmax, ymax), ymax - ymin
    if edge == "west":
        return (-1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (xmin, ymin), ymax - ymin
    raise ValueError(f"unknown sheet edge: {edge}")


def bend_profile_face(radius, thickness, angle_degrees, leg_straight):
    """Bend + leg cross-section face in local (outward, up) coordinates,
    bend centre at the origin, base top at v = -radius."""
    if leg_straight <= 0.01:
        raise ValueError("flange height must exceed the bend radius")
    theta = math.radians(angle_degrees)
    sin_t, cos_t = math.sin(theta), math.cos(theta)
    radial = (sin_t, -cos_t)  # centre -> leg inner face at bend end
    leg_dir = (cos_t, sin_t)
    inner_start = (0.0, -radius)
    inner_end = (radius * radial[0], radius * radial[1])
    inner_tip = (
        inner_end[0] + leg_straight * leg_dir[0],
        inner_end[1] + leg_straight * leg_dir[1],
    )
    outer_tip = (inner_tip[0] + thickness * radial[0], inner_tip[1] + thickness * radial[1])
    outer_end = ((radius + thickness) * radial[0], (radius + thickness) * radial[1])
    outer_start = (0.0, -(radius + thickness))
    mid_angle = theta / 2 - math.pi / 2
    builder = BRepBuilderAPI_MakeWire()
    inner_arc = GC_MakeArcOfCircle(
        pnt(*inner_start),
        pnt(radius * math.cos(mid_angle), radius * math.sin(mid_angle)),
        pnt(*inner_end),
    ).Value()
    builder.Add(BRepBuilderAPI_MakeEdge(inner_arc).Edge())
    builder.Add(BRepBuilderAPI_MakeEdge(pnt(*inner_end), pnt(*inner_tip)).Edge())
    builder.Add(BRepBuilderAPI_MakeEdge(pnt(*inner_tip), pnt(*outer_tip)).Edge())
    builder.Add(BRepBuilderAPI_MakeEdge(pnt(*outer_tip), pnt(*outer_end)).Edge())
    outer_arc = GC_MakeArcOfCircle(
        pnt(*outer_end),
        pnt(
            (radius + thickness) * math.cos(mid_angle),
            (radius + thickness) * math.sin(mid_angle),
        ),
        pnt(*outer_start),
    ).Value()
    builder.Add(BRepBuilderAPI_MakeEdge(outer_arc).Edge())
    builder.Add(BRepBuilderAPI_MakeEdge(pnt(*outer_start), pnt(*inner_start)).Edge())
    wire = builder.Wire()
    return BRepBuilderAPI_MakeFace(gp_Pln(pnt(0, 0), gp_Dir(0, 0, 1)), wire).Face()


def edge_flange_body(shape, edge, height, angle, radius, thickness, relief, position):
    """Trim the base at the bend tangent and fuse bend + leg."""
    positive(thickness, "sheet thickness")
    positive(radius, "bend radius")
    if not 0 < angle <= 270:
        raise ValueError("flange angle must be in (0, 270] degrees")
    outward, along, corner, span = sheet_edge_frame(shape, edge)
    (_, _, zmin), (_, _, zmax) = bbox(shape)
    length = span - 2 * relief
    if length <= 0:
        raise ValueError("relief width consumes the whole flange edge")
    shift = {"inside": 0.0, "outside": thickness, "tangent": radius + thickness}.get(position)
    if shift is None:
        raise ValueError(f"unknown bend position: {position}")
    # Trim everything outward of the bend tangent plane.
    trim_offset = shift - (radius + thickness)  # from the base edge, outward+
    (xmin, ymin, _), (xmax, ymax, _) = bbox(shape)
    pad = span + abs(trim_offset) + 100
    if edge == "north":
        trim = BRepPrimAPI_MakeBox(
            pnt(xmin - pad, ymax + trim_offset, zmin - pad),
            pnt(xmax + pad, ymax + pad, zmax + pad),
        ).Shape()
    elif edge == "south":
        trim = BRepPrimAPI_MakeBox(
            pnt(xmin - pad, ymin - pad, zmin - pad),
            pnt(xmax + pad, ymin - trim_offset, zmax + pad),
        ).Shape()
    elif edge == "east":
        trim = BRepPrimAPI_MakeBox(
            pnt(xmax + trim_offset, ymin - pad, zmin - pad),
            pnt(xmax + pad, ymax + pad, zmax + pad),
        ).Shape()
    else:
        trim = BRepPrimAPI_MakeBox(
            pnt(xmin - pad, ymin - pad, zmin - pad),
            pnt(xmin - trim_offset, ymax + pad, zmax + pad),
        ).Shape()
    trimmed = BRepAlgoAPI_Cut(shape, trim).Shape()
    face = bend_profile_face(radius, thickness, angle, height - radius)
    prism = BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, length)).Shape()
    origin = (
        corner[0] + along[0] * relief + outward[0] * trim_offset,
        corner[1] + along[1] * relief + outward[1] * trim_offset,
        zmin + thickness + radius,
    )
    tool = on_frame(prism, (origin, outward, (0.0, 0.0, 1.0), along))
    return BRepAlgoAPI_Fuse(trimmed, tool).Shape()


def edge_flange_feature_body(shape, feature, rule):
    radius = sheet_value(feature, rule, "bendRadius")
    thickness = sheet_value(feature, rule, "thickness")
    relief = sheet_value(feature, rule, "reliefWidth")
    edges = feature.get("edges") or []
    if not edges:
        raise ValueError("edge flange needs at least one edge")
    if len(edges) > 1 and feature.get("cornerTreatment", "miter") == "miter":
        relief = max(relief, radius + thickness)
    for edge in edges:
        shape = edge_flange_body(
            shape,
            edge,
            float(feature.get("height", 20)),
            float(feature.get("angle", 90)),
            radius,
            thickness,
            relief,
            feature.get("bendPosition", "inside"),
        )
    return shape


def hem_body(shape, feature, rule):
    radius = sheet_value(feature, rule, "bendRadius")
    thickness = sheet_value(feature, rule, "thickness")
    angle = HEM_ANGLES.get(feature.get("hemType", "closed"))
    if angle is None:
        raise ValueError(f"unknown hem type: {feature.get('hemType')}")
    if feature.get("hemType") == "open":
        radius = max(radius, thickness)
    return edge_flange_body(
        shape,
        feature.get("edge", "north"),
        float(feature.get("length", 10)) + radius,
        angle,
        radius,
        thickness,
        sheet_value(feature, rule, "reliefWidth"),
        "inside",
    )


def bend_feature_body(shape, feature, rule):
    radius = sheet_value(feature, rule, "bendRadius")
    thickness = sheet_value(feature, rule, "thickness")
    angle = float(feature.get("angle", 90))
    allowance = math.radians(abs(angle)) * (radius + float(rule["kFactor"]) * thickness)
    leg_straight = float(feature.get("distanceFromEdge", 20)) - allowance
    return edge_flange_body(
        shape,
        feature.get("edge", "north"),
        leg_straight + radius,
        angle,
        radius,
        thickness,
        sheet_value(feature, rule, "reliefWidth"),
        "inside",
    )


def contour_flange_body(shape, feature, rule):
    thickness = positive(sheet_value(feature, rule, "thickness"), "sheet thickness")
    relief = sheet_value(feature, rule, "reliefWidth")
    profile = [(float(p[0]), float(p[1])) for p in feature.get("profile") or []]
    if len(profile) < 2:
        raise ValueError("contour flange profile needs at least two points")
    # Ribbon polygon: centreline profile offset ±thickness/2 on normals.
    offsets = []
    for i, point in enumerate(profile):
        prev_p = profile[max(i - 1, 0)]
        next_p = profile[min(i + 1, len(profile) - 1)]
        dx, dy = next_p[0] - prev_p[0], next_p[1] - prev_p[1]
        norm = math.hypot(dx, dy) or 1.0
        offsets.append((-dy / norm * thickness / 2, dx / norm * thickness / 2))
    polygon = [(p[0] + o[0], p[1] + o[1]) for p, o in zip(profile, offsets)] + [
        (p[0] - o[0], p[1] - o[1]) for p, o in reversed(list(zip(profile, offsets)))
    ]
    builder = BRepBuilderAPI_MakeWire()
    for i, point in enumerate(polygon):
        nxt = polygon[(i + 1) % len(polygon)]
        builder.Add(BRepBuilderAPI_MakeEdge(pnt(*point), pnt(*nxt)).Edge())
    face = BRepBuilderAPI_MakeFace(gp_Pln(pnt(0, 0), gp_Dir(0, 0, 1)), builder.Wire()).Face()
    outward, along, corner, span = sheet_edge_frame(shape, feature.get("edge", "north"))
    (_, _, zmin), _ = bbox(shape)
    length = span - 2 * relief
    if length <= 0:
        raise ValueError("relief width consumes the whole flange edge")
    prism = BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, length)).Shape()
    origin = (
        corner[0] + along[0] * relief,
        corner[1] + along[1] * relief,
        zmin + thickness,
    )
    tool = on_frame(prism, (origin, outward, (0.0, 0.0, 1.0), along))
    return BRepAlgoAPI_Fuse(shape, tool).Shape()


def punch_body(shape, feature):
    (_, _, zmin), (_, _, zmax) = bbox(shape)
    x, y = (float(v) for v in feature.get("position", [0, 0]))
    diameter = positive(feature.get("diameter", 6), "punch diameter")
    size = float(feature.get("size", diameter))
    height = zmax - zmin + 2
    shape_kind = feature.get("shape", "circle")
    if shape_kind == "circle":
        tool = cylinder_tool(x, y, zmin - 1, diameter / 2, height)
    elif shape_kind == "slot":
        straight = max(size - diameter, 0)
        parts = [
            BRepPrimAPI_MakeBox(
                pnt(x - diameter / 2, y - straight / 2, zmin - 1),
                pnt(x + diameter / 2, y + straight / 2, zmax + 1),
            ).Shape(),
            cylinder_tool(x, y - straight / 2, zmin - 1, diameter / 2, height),
            cylinder_tool(x, y + straight / 2, zmin - 1, diameter / 2, height),
        ]
        tool = fuse_all(parts)
    elif shape_kind == "rectangle":
        radius = min(float(feature.get("cornerRadius", 0)), diameter / 2, size / 2)
        if radius <= 0:
            tool = BRepPrimAPI_MakeBox(
                pnt(x - diameter / 2, y - size / 2, zmin - 1),
                pnt(x + diameter / 2, y + size / 2, zmax + 1),
            ).Shape()
        else:
            parts = [
                BRepPrimAPI_MakeBox(
                    pnt(x - diameter / 2 + radius, y - size / 2, zmin - 1),
                    pnt(x + diameter / 2 - radius, y + size / 2, zmax + 1),
                ).Shape(),
                BRepPrimAPI_MakeBox(
                    pnt(x - diameter / 2, y - size / 2 + radius, zmin - 1),
                    pnt(x + diameter / 2, y + size / 2 - radius, zmax + 1),
                ).Shape(),
            ]
            for sx in (-1, 1):
                for sy in (-1, 1):
                    parts.append(
                        cylinder_tool(
                            x + sx * (diameter / 2 - radius),
                            y + sy * (size / 2 - radius),
                            zmin - 1,
                            radius,
                            height,
                        )
                    )
            tool = fuse_all(parts)
    else:
        raise ValueError(f"unknown punch shape: {shape_kind}")
    return BRepAlgoAPI_Cut(shape, tool).Shape()


def unfold_body(design, upto_index, sketches):
    """Flat-pattern blank solid from the sheet features before `upto_index`
    (same developed-length definitions as the TS flat-pattern engine)."""
    rule = sheet_rule(design)
    features = design.get("features", [])[:upto_index]
    flange = next(
        (f for f in features if f.get("kind") == "flange" and not f.get("suppressed")), None
    )
    if flange is None:
        raise ValueError("unfold needs a base flange first")
    sketch = sketches.get(flange.get("sketchId"))
    if sketch is None:
        raise ValueError("unfold: base flange sketch is missing")
    xs, ys = [], []
    for entity in profile_entities(sketch.get("entities", [])):
        if entity.get("type") == "circle":
            xs += [entity["cx"] - entity["r"], entity["cx"] + entity["r"]]
            ys += [entity["cy"] - entity["r"], entity["cy"] + entity["r"]]
        else:
            xs += [entity["x1"], entity["x2"]]
            ys += [entity["y1"], entity["y2"]]
    expansion = {"north": 0.0, "south": 0.0, "east": 0.0, "west": 0.0}

    def developed(angle, radius, thickness, leg_straight):
        allowance = math.radians(abs(angle)) * (radius + float(rule["kFactor"]) * thickness)
        return max(allowance + leg_straight - (radius + thickness), 0.0)

    for feature in features:
        if feature.get("suppressed"):
            continue
        kind = feature.get("kind")
        radius = sheet_value(feature, rule, "bendRadius") if kind != "contourFlange" else 0
        thickness = sheet_value(feature, rule, "thickness") if kind != "sketch" else 0
        if kind == "edgeFlange":
            for edge in feature.get("edges") or []:
                expansion[edge] += developed(
                    float(feature.get("angle", 90)),
                    radius,
                    thickness,
                    max(float(feature.get("height", 20)) - radius, 0),
                )
        elif kind == "hem":
            expansion[feature.get("edge", "north")] += developed(
                HEM_ANGLES[feature.get("hemType", "closed")],
                radius,
                thickness,
                float(feature.get("length", 10)),
            )
        elif kind == "bend":
            angle = float(feature.get("angle", 90))
            allowance = math.radians(abs(angle)) * (radius + float(rule["kFactor"]) * thickness)
            expansion[feature.get("edge", "north")] += developed(
                angle,
                radius,
                thickness,
                max(float(feature.get("distanceFromEdge", 20)) - allowance, 0),
            )
        elif kind == "contourFlange":
            profile = feature.get("profile") or []
            length = sum(
                math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1])
                for i in range(1, len(profile))
            )
            expansion[feature.get("edge", "north")] += max(length - thickness, 0)
    thickness = positive(sheet_value(flange, rule, "thickness"), "flange thickness")
    return BRepPrimAPI_MakeBox(
        pnt(min(xs) - expansion["west"], min(ys) - expansion["south"], 0),
        pnt(max(xs) + expansion["east"], max(ys) + expansion["north"], thickness),
    ).Shape()



# --- Form / T-spline sculpting (parity §6, slice 33) -------------------
# Mirror of packages/client/src/lib/cad/form.ts: primitive control net + operation
# replay, sewn into a shell; closed nets become solids on
# finish-form (convert=solid, the default), open nets stay sheets
# unless a thicken operation walls them. Creases shape the TS smooth
# surface; the kernel converts the control net itself.


def _form_net_builder():
    vertices, faces, index = [], [], {}

    def vertex(p):
        key = tuple(round(v * 1e6) for v in p)
        if key not in index:
            index[key] = len(vertices)
            vertices.append(tuple(float(v) for v in p))
        return index[key]

    def face(points):
        ids = [vertex(p) for p in points]
        if len(set(ids)) >= 3:
            faces.append(ids)

    def grid(rows, wrap_u=False, wrap_v=False, flip=False):
        nv = len(rows)
        nu = len(rows[0]) if rows else 0
        for j in range(nv if wrap_v else nv - 1):
            for i in range(nu if wrap_u else nu - 1):
                quad = [
                    rows[j][i],
                    rows[j][(i + 1) % nu],
                    rows[(j + 1) % nv][(i + 1) % nu],
                    rows[(j + 1) % nv][i],
                ]
                face([quad[0], quad[3], quad[2], quad[1]] if flip else quad)

    return vertices, faces, face, grid


def form_primitive_net(primitive, size, segments, origin):
    size = [max(0.1, abs(float(v))) for v in (list(size) + [40, 40, 40])[:3]]
    origin = [float(v) for v in (list(origin or [0, 0, 0]) + [0, 0, 0])[:3]]
    u = max(1, min(64, int(round(float((segments or [4, 4])[0])))))
    v = max(1, min(64, int(round(float((segments or [4, 4])[1])))))
    vertices, faces, face, grid = _form_net_builder()

    def at(p):
        return tuple(p[i] + origin[i] for i in range(3))

    if primitive == "plane":
        grid(
            [
                [at(((i / u - 0.5) * size[0], (j / v - 0.5) * size[1], 0)) for i in range(u + 1)]
                for j in range(v + 1)
            ]
        )
    elif primitive in ("box", "quadball"):
        half = [s / 2 for s in size]
        n = max(u, v)

        def project(p):
            if primitive == "box":
                return at(p)
            d = math.sqrt(sum((p[i] / half[i]) ** 2 for i in range(3))) or 1
            return at(tuple(p[i] / d for i in range(3)))

        for fixed, sign in [(2, 1), (2, -1), (1, 1), (1, -1), (0, 1), (0, -1)]:
            others = [axis for axis in range(3) if axis != fixed]
            rows = []
            for j in range(n + 1):
                row = []
                for i in range(n + 1):
                    p = [0.0, 0.0, 0.0]
                    p[fixed] = sign * half[fixed]
                    p[others[0]] = (i / n - 0.5) * 2 * half[others[0]]
                    p[others[1]] = (j / n - 0.5) * 2 * half[others[1]]
                    row.append(project(p))
                rows.append(row)
            grid(rows, flip=(fixed == 1) == (sign > 0))
    elif primitive in ("cylinder", "pipe"):
        r = size[0] / 2
        rows = [
            [
                at(
                    (
                        r * math.cos(i / u * 2 * math.pi),
                        r * math.sin(i / u * 2 * math.pi),
                        (j / v - 0.5) * size[2],
                    )
                )
                for i in range(u)
            ]
            for j in range(v + 1)
        ]
        grid(rows, wrap_u=True)
        if primitive == "cylinder":
            for i in range(u):
                nxt = (i + 1) % u
                face([at((0, 0, -size[2] / 2)), rows[0][nxt], rows[0][i]])
                face([at((0, 0, size[2] / 2)), rows[v][i], rows[v][nxt]])
    elif primitive == "sphere":
        radii = [s / 2 for s in size]
        rows = []
        for j in range(1, v):
            phi = j / v * math.pi
            rows.append(
                [
                    at(
                        (
                            radii[0] * math.sin(phi) * math.cos(i / u * 2 * math.pi),
                            radii[1] * math.sin(phi) * math.sin(i / u * 2 * math.pi),
                            radii[2] * math.cos(phi),
                        )
                    )
                    for i in range(u)
                ]
            )
        grid(rows, wrap_u=True, flip=True)
        for i in range(u):
            nxt = (i + 1) % u
            face([at((0, 0, radii[2])), rows[0][i], rows[0][nxt]])
            face([at((0, 0, -radii[2])), rows[-1][nxt], rows[-1][i]])
    elif primitive == "torus":
        major, minor = size[0] / 2, max(0.05, size[1] / 2)
        rows = []
        for j in range(v):
            phi = j / v * 2 * math.pi
            row = []
            for i in range(u):
                t = i / u * 2 * math.pi
                ring = major + minor * math.cos(phi)
                row.append(at((ring * math.cos(t), ring * math.sin(t), minor * math.sin(phi))))
            rows.append(row)
        grid(rows, wrap_u=True, wrap_v=True)
    else:
        raise ValueError(f"unknown form primitive: {primitive}")
    return vertices, faces


def _form_centroid(points):
    return tuple(sum(p[i] for p in points) / len(points) for i in range(3))


def _form_rotate(point, axis, angle_degrees, pivot):
    t = math.radians(angle_degrees)
    c, s = math.cos(t), math.sin(t)
    x, y, z = (point[i] - pivot[i] for i in range(3))
    if axis == "x":
        rotated = (x, y * c - z * s, y * s + z * c)
    elif axis == "y":
        rotated = (x * c + z * s, y, -x * s + z * c)
    else:
        rotated = (x * c - y * s, x * s + y * c, z)
    return tuple(rotated[i] + pivot[i] for i in range(3))


def form_apply_operations(vertices, faces, operations):
    vertices = [tuple(p) for p in vertices]
    faces = [list(f) for f in faces]
    state = {"symmetry": None, "thicken": None, "convert": None}
    plane_axis = {"XY": 2, "XZ": 1, "YZ": 0}

    def weld(groups):
        nonlocal faces
        remap = {}
        for group in groups:
            valid = [i for i in group if 0 <= i < len(vertices)]
            if len(valid) < 2:
                continue
            vertices[valid[0]] = _form_centroid([vertices[i] for i in valid])
            for i in valid[1:]:
                remap[i] = valid[0]
        if remap:
            faces = [
                [value for k, value in enumerate(mapped) if value != mapped[(k + 1) % len(mapped)]]
                for mapped in ([remap.get(i, i) for i in f] for f in faces)
            ]
            faces = [f for f in faces if len(set(f)) >= 3]

    for op in operations or []:
        kind = op.get("op")
        if kind == "edit":
            mode = op.get("selectionMode", "vertex")
            selected = set()
            if mode == "face":
                for index in op.get("selection") or []:
                    if 0 <= index < len(faces):
                        selected.update(faces[index])
            elif mode == "edge":
                edges = sorted(
                    {
                        tuple(sorted((f[i], f[(i + 1) % len(f)])))
                        for f in faces
                        for i in range(len(f))
                    },
                    key=lambda e: f"{e[0]}-{e[1]}",
                )
                for index in op.get("selection") or []:
                    if 0 <= index < len(edges):
                        selected.update(edges[index])
            else:
                selected = {i for i in (op.get("selection") or []) if 0 <= i < len(vertices)}
            if not selected:
                continue
            pivot = _form_centroid([vertices[i] for i in selected])
            translation = op.get("translation") or [0, 0, 0]
            factors = op.get("scale") or [1, 1, 1]
            falloff = max(0.0, float(op.get("falloffRadius") or 0))

            def transform(p):
                scaled = tuple(pivot[i] + (p[i] - pivot[i]) * float(factors[i]) for i in range(3))
                rotated = _form_rotate(
                    scaled, op.get("rotationAxis", "z"), float(op.get("rotationAngle") or 0), pivot
                )
                return tuple(rotated[i] + float(translation[i]) for i in range(3))

            moved = {}
            for i, p in enumerate(vertices):
                weight = 1.0 if i in selected else 0.0
                if weight == 0 and falloff > 0:
                    nearest = min(
                        math.dist(p, vertices[s]) for s in selected
                    )
                    if nearest < falloff:
                        t = 1 - nearest / falloff
                        weight = t * t * (3 - 2 * t)
                if weight > 0:
                    target = transform(p)
                    moved[i] = tuple(p[k] + (target[k] - p[k]) * weight for k in range(3))
            for i, p in moved.items():
                vertices[i] = p
            if state["symmetry"]:
                axis = plane_axis[state["symmetry"][0]]
                offset = state["symmetry"][1]
                for i, p in moved.items():
                    target = list(p)
                    target[axis] = 2 * offset - target[axis]
                    candidates = [
                        (math.dist(q, target), j)
                        for j, q in enumerate(vertices)
                        if j != i and j not in moved
                    ]
                    if candidates:
                        distance, j = min(candidates)
                        if distance < 1e-6 + falloff:
                            vertices[j] = tuple(target)
        elif kind == "insertEdge":
            a, b = (op.get("edge") or [None, None])[:2]
            if a is None or b is None or not (0 <= a < len(vertices) and 0 <= b < len(vertices)):
                continue
            mid = len(vertices)
            vertices.append(tuple((vertices[a][k] + vertices[b][k]) / 2 for k in range(3)))
            new_faces = []
            for f in faces:
                expanded = []
                for i, value in enumerate(f):
                    expanded.append(value)
                    nxt = f[(i + 1) % len(f)]
                    if (value, nxt) in ((a, b), (b, a)):
                        expanded.append(mid)
                new_faces.append(expanded)
            faces = new_faces
        elif kind == "insertPoint":
            index = op.get("face")
            if index is None or not (0 <= index < len(faces)):
                continue
            f = faces[index]
            centre = len(vertices)
            vertices.append(_form_centroid([vertices[i] for i in f]))
            faces = (
                faces[:index]
                + [[f[i], f[(i + 1) % len(f)], centre] for i in range(len(f))]
                + faces[index + 1 :]
            )
        elif kind == "subdivide":
            selected = {i for i in (op.get("faces") or []) if 0 <= i < len(faces)}
            midpoints = {}

            def midpoint(a, b):
                key = tuple(sorted((a, b)))
                if key not in midpoints:
                    midpoints[key] = len(vertices)
                    vertices.append(
                        tuple((vertices[a][k] + vertices[b][k]) / 2 for k in range(3))
                    )
                return midpoints[key]

            new_faces = []
            for index, f in enumerate(faces):
                if selected and index not in selected:
                    new_faces.append(f)
                    continue
                centre = len(vertices)
                vertices.append(_form_centroid([vertices[i] for i in f]))
                for i, value in enumerate(f):
                    new_faces.append(
                        [
                            value,
                            midpoint(value, f[(i + 1) % len(f)]),
                            centre,
                            midpoint(f[i - 1], value),
                        ]
                    )
            faces = new_faces
        elif kind == "bridge":
            a = [i for i in (op.get("a") or []) if 0 <= i < len(vertices)]
            b = [i for i in (op.get("b") or []) if 0 <= i < len(vertices)]
            if len(a) >= 2 and len(a) == len(b):
                for i in range(len(a)):
                    nxt = (i + 1) % len(a)
                    faces.append([a[i], a[nxt], b[nxt], b[i]])
        elif kind == "fillHole":
            loop = op.get("loop") or []
            if len(loop) < 3:
                counts = {}
                directed = {}
                for f in faces:
                    for i in range(len(f)):
                        a, b = f[i], f[(i + 1) % len(f)]
                        counts[tuple(sorted((a, b)))] = counts.get(tuple(sorted((a, b))), 0) + 1
                        directed[(a, b)] = True
                nxt_map = {
                    a: b
                    for (a, b) in directed
                    if counts.get(tuple(sorted((a, b))), 0) == 1
                }
                if nxt_map:
                    start = next(iter(nxt_map))
                    loop = [start]
                    current = nxt_map.get(start)
                    while current is not None and current != start and len(loop) <= len(nxt_map):
                        loop.append(current)
                        current = nxt_map.get(current)
            if len(loop) >= 3:
                centre = len(vertices)
                vertices.append(_form_centroid([vertices[i] for i in loop]))
                for i in range(len(loop)):
                    faces.append([loop[(i + 1) % len(loop)], loop[i], centre])
        elif kind == "crease":
            pass  # smooth-surface data; kernel converts the control net
        elif kind == "weld":
            weld([op.get("vertices") or []])
        elif kind == "mergeEdges":
            a, b = op.get("a") or [], op.get("b") or []
            if len(a) == 2 and len(b) == 2:
                direct = math.dist(vertices[a[0]], vertices[b[0]]) + math.dist(
                    vertices[a[1]], vertices[b[1]]
                )
                crossed = math.dist(vertices[a[0]], vertices[b[1]]) + math.dist(
                    vertices[a[1]], vertices[b[0]]
                )
                weld(
                    [[a[0], b[0]], [a[1], b[1]]]
                    if direct <= crossed
                    else [[a[0], b[1]], [a[1], b[0]]]
                )
        elif kind == "symmetry":
            if op.get("clear"):
                state["symmetry"] = None
            else:
                plane = op.get("plane") if op.get("plane") in plane_axis else "YZ"
                offset = float(op.get("offset") or 0)
                state["symmetry"] = (plane, offset)
                axis = plane_axis[plane]
                snapshot = list(vertices)
                snapped = []
                for p in snapshot:
                    mirrored = list(p)
                    mirrored[axis] = 2 * offset - mirrored[axis]
                    nearest = min(math.dist(q, mirrored) for q in snapshot)
                    snapped.append(
                        p
                        if nearest < 1e-6
                        else tuple((p[k] + mirrored[k]) / 2 for k in range(3))
                    )
                vertices = snapped
        elif kind == "circularSymmetry":
            count = max(2, min(64, int(op.get("count") or 2)))
            pivot = _form_centroid(vertices)
            base_vertices, base_faces = len(vertices), [list(f) for f in faces]
            for copy in range(1, count):
                for p in vertices[:base_vertices]:
                    vertices.append(
                        _form_rotate(p, op.get("axis", "z"), 360 / count * copy, pivot)
                    )
                for f in base_faces:
                    faces.append([i + copy * base_vertices for i in f])
        elif kind == "thicken":
            state["thicken"] = (
                float(op.get("thickness") or 0),
                op.get("direction") or "outside",
            )
        elif kind == "pull":
            reference = [tuple(float(v) for v in p) for p in (op.get("referencePoints") or [])]
            strength = max(0.0, min(1.0, float(op.get("strength", 1))))
            if reference:
                vertices = [
                    tuple(
                        p[k] + (min(reference, key=lambda q: math.dist(q, p))[k] - p[k]) * strength
                        for k in range(3)
                    )
                    for p in vertices
                ]
        elif kind == "convert":
            state["convert"] = "surface" if op.get("target") == "surface" else "solid"
    return vertices, faces, state



def subdivide_form_net(vertices, faces, creases, levels):
    """Catmull-Clark step(s), crease/boundary sharp — mirrors
    subdivideFormBody in packages/client/src/lib/cad/form/part-03.ts."""
    crease_keys = {tuple(sorted(pair)) for pair in creases or []}
    for _ in range(max(0, min(4, int(levels)))):
        edge_faces = {}
        for fi, face in enumerate(faces):
            for i in range(len(face)):
                key = tuple(sorted((face[i], face[(i + 1) % len(face)])))
                edge_faces.setdefault(key, []).append(fi)
        face_points = [
            tuple(sum(vertices[i][k] for i in face) / len(face) for k in range(3))
            for face in faces
        ]
        new_vertices = list(face_points)
        edge_point = {}
        for (a, b), adjacent in edge_faces.items():
            boundary = len(adjacent) == 1
            if boundary or (a, b) in crease_keys:
                point = tuple((vertices[a][k] + vertices[b][k]) / 2 for k in range(3))
            else:
                point = tuple(
                    (
                        vertices[a][k]
                        + vertices[b][k]
                        + sum(face_points[f][k] for f in adjacent)
                    )
                    / (2 + len(adjacent))
                    for k in range(3)
                )
            edge_point[(a, b)] = len(new_vertices)
            new_vertices.append(point)
        neighbours = {}
        sharp = {}
        for (a, b), adjacent in edge_faces.items():
            neighbours.setdefault(a, []).append(b)
            neighbours.setdefault(b, []).append(a)
            if len(adjacent) == 1 or (a, b) in crease_keys:
                sharp.setdefault(a, []).append(b)
                sharp.setdefault(b, []).append(a)
        vertex_faces = {}
        for fi, face in enumerate(faces):
            for v in face:
                vertex_faces.setdefault(v, []).append(fi)
        vertex_point = []
        for index, vertex in enumerate(vertices):
            sharp_neighbours = sharp.get(index, [])
            if len(sharp_neighbours) >= 2:
                n0, n1 = sharp_neighbours[:2]
                point = tuple(
                    (6 * vertex[k] + vertices[n0][k] + vertices[n1][k]) / 8
                    for k in range(3)
                )
            elif len(sharp_neighbours) == 1:
                point = vertex
            else:
                adjacent = vertex_faces.get(index, [])
                n = max(1, len(adjacent))
                face_avg = tuple(
                    sum(face_points[f][k] for f in adjacent) / n for k in range(3)
                )
                edge_avg = tuple(
                    sum((vertex[k] + vertices[m][k]) / 2 for m in neighbours.get(index, []))
                    / max(1, len(neighbours.get(index, [])))
                    for k in range(3)
                )
                point = tuple(
                    (face_avg[k] + 2 * edge_avg[k] + (n - 3) * vertex[k]) / n
                    for k in range(3)
                )
            vertex_point.append(len(new_vertices))
            new_vertices.append(point)
        new_faces = []
        for fi, face in enumerate(faces):
            for i, corner in enumerate(face):
                nxt = face[(i + 1) % len(face)]
                prev = face[(i - 1) % len(face)]
                new_faces.append(
                    [
                        vertex_point[corner],
                        edge_point[tuple(sorted((corner, nxt)))],
                        fi,
                        edge_point[tuple(sorted((prev, corner)))],
                    ]
                )
        new_creases = []
        for a, b in crease_keys:
            mid = edge_point[(a, b)]
            new_creases.append([vertex_point[a], mid])
            new_creases.append([mid, vertex_point[b]])
        vertices, faces, creases = new_vertices, new_faces, new_creases
        crease_keys = {tuple(sorted(pair)) for pair in creases}
    return vertices, faces

def form_body(shape, feature):
    """Form feature -> B-rep body (finish-form conversion)."""
    if feature.get("sourceFace") and shape is not None:
        (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
        z = zmax if feature["sourceFace"] == "top" else zmin
        segments = feature.get("segments") or [4, 4]
        u = max(1, min(64, int(segments[0])))
        v = max(1, min(64, int(segments[1])))
        vertices, faces, _face, grid = _form_net_builder()
        grid(
            [
                [
                    (xmin + (xmax - xmin) * i / u, ymin + (ymax - ymin) * j / v, z)
                    for i in range(u + 1)
                ]
                for j in range(v + 1)
            ]
        )
    elif isinstance(feature.get("body"), dict) and feature["body"].get("vertices"):
        # Body model (formPrimitive body + finish/thicken/subdivision).
        body = feature["body"]
        vertices = [tuple(float(c) for c in point) for point in body["vertices"]]
        faces = [[int(i) for i in face] for face in body.get("faces", [])]
        vertices, faces = subdivide_form_net(
            vertices, faces, body.get("creases"), feature.get("subdivision", 1)
        )
        operations = list(feature.get("operations") or [])
        if feature.get("finish") == "surface":
            operations.append({"op": "convert", "target": "surface"})
        thicken = float(feature.get("thickenMm") or 0)
        if thicken > 0:
            operations.append(
                {
                    "op": "thicken",
                    "thickness": thicken,
                    "direction": feature.get("thickenDirection", "both"),
                }
            )
        feature = {**feature, "operations": operations}
    else:
        vertices, faces = form_primitive_net(
            feature.get("primitive", "box"),
            feature.get("size") or [40, 40, 40],
            feature.get("segments"),
            feature.get("origin"),
        )
    vertices, faces, state = form_apply_operations(
        vertices, faces, feature.get("operations") or []
    )
    sewing = BRepBuilderAPI_Sewing(1e-6)
    for f in faces:
        points = [vertices[i] for i in f]
        # Split non-planar quads into triangles.
        chunks = [points]
        if len(points) == 4:
            normal = vec_cross(vec_sub(points[1], points[0]), vec_sub(points[3], points[0]))
            if abs(sum(normal[k] * (points[2][k] - points[0][k]) for k in range(3))) > 1e-9:
                chunks = [
                    [points[0], points[1], points[2]],
                    [points[0], points[2], points[3]],
                ]
        for chunk in chunks:
            wire = BRepBuilderAPI_MakeWire()
            for i in range(len(chunk)):
                a, b = chunk[i], chunk[(i + 1) % len(chunk)]
                if math.dist(a, b) > 1e-12:
                    wire.Add(BRepBuilderAPI_MakeEdge(pnt(*a), pnt(*b)).Edge())
            sewing.Add(BRepBuilderAPI_MakeFace(wire.Wire(), True).Face())
    sewing.Perform()
    body = sewing.SewedShape()
    counts = {}
    for f in faces:
        for i in range(len(f)):
            key = tuple(sorted((f[i], f[(i + 1) % len(f)])))
            counts[key] = counts.get(key, 0) + 1
    closed = bool(faces) and all(count == 2 for count in counts.values())
    if closed and state["convert"] != "surface":
        for shell in subshapes(body, TopAbs_SHELL):
            try:
                solid = BRepBuilderAPI_MakeSolid(TopoDS.Shell(shell)).Solid()
            except Exception:
                continue
            props = GProp_GProps()
            BRepGProp.VolumeProperties_s(solid, props)
            if abs(props.Mass()) > 1e-9:
                body = solid.Reversed() if props.Mass() < 0 else solid
                break
    if state["thicken"] and state["thicken"][0] > 0 and not closed:
        body = thicken_sheet(body, state["thicken"][0], state["thicken"][1])
    return body


def apply_feature(shape, feature, sketches, planes=None, design=None):
    kind = feature.get("kind")
    planes = planes or {}
    if kind in ("constructionPlane", "constructionAxis", "constructionPoint"):
        # Reference geometry: validate the frame, body unchanged.
        reference_geometry({"features": [feature]})
        return shape
    if kind == "extrude":
        return combine(
            shape, extrude_tool(feature, sketches, planes, shape), feature.get("operation", "join")
        )
    if kind == "revolve":
        return combine(
            shape, revolve_tool(feature, sketches, planes), feature.get("operation", "join")
        )
    if kind == "surfaceExtrude":
        return combine(
            shape, surface_extrude_tool(feature, sketches, planes), feature.get("operation", "new")
        )
    if kind == "surfaceRevolve":
        return combine(
            shape, surface_revolve_tool(feature, sketches, planes), feature.get("operation", "new")
        )
    if kind == "surfaceLoft":
        return combine(
            shape, surface_loft_tool(feature, sketches), feature.get("operation", "new")
        )
    if kind == "patch":
        return combine(shape, patch_tool(feature, sketches, planes), feature.get("operation", "new"))
    if kind in ("surfaceSweep", "sweepSurface"):
        return combine(
            shape, surface_sweep_tool(feature, sketches, planes), feature.get("operation", "new")
        )
    if kind == "ruledSurface":
        return combine(
            shape, ruled_surface_tool(feature, sketches), feature.get("operation", "new")
        )
    if kind == "form":
        return combine(
            shape, form_body(shape, feature), feature.get("operation", "new")
        )
    if kind == "rib":
        return combine(shape, rib_tool(feature, sketches, planes), feature.get("operation", "join"))
    if kind == "flange":
        return combine(
            shape,
            flange_tool(feature, sketches, planes, sheet_rule(design)),
            feature.get("operation", "new"),
        )
    if kind == "primitive":
        return combine(shape, primitive_tool(feature), feature.get("operation", "join"))
    if kind == "import":
        return combine(shape, import_tool(feature), feature.get("operation", "new"))
    if kind == "sweep":
        return combine(shape, sweep_tool(feature, sketches, planes), feature.get("operation", "join"))
    if kind == "loft":
        return combine(shape, loft_tool(feature, sketches), feature.get("operation", "join"))
    if kind == "coil":
        return combine(shape, coil_tool(feature), feature.get("operation", "join"))
    if kind == "pipe":
        return combine(shape, pipe_tool(feature), feature.get("operation", "join"))
    if shape is None:
        raise ValueError(f"{feature.get('name')} needs a body first (extrude or primitive)")
    if kind == "fillet":
        return fillet_body(shape, feature)
    if kind == "chamfer":
        return chamfer_body(shape, feature)
    if kind == "shell":
        return shell_body(shape, feature)
    if kind == "draft":
        return draft_body(shape, feature)
    if kind == "emboss":
        mode = feature.get("mode", "emboss")
        return combine(
            shape,
            emboss_tool(shape, feature, sketches),
            feature.get("operation", "join" if mode == "emboss" else "cut"),
        )
    if kind == "hole":
        return BRepAlgoAPI_Cut(shape, hole_tool(shape, feature)).Shape()
    if kind == "thread":
        return thread_body(shape, feature)
    if kind == "mirror":
        return mirror_body(shape, feature)
    if kind == "pattern":
        return pattern_body(shape, feature)
    if kind == "scale":
        return scale_body(shape, feature)
    if kind == "move":
        return move_body(shape, feature)
    if kind == "combine":
        return combine_body(shape, feature)
    if kind == "align":
        return align_body(shape, feature)
    if kind == "split":
        return split_body(shape, feature)
    if kind == "trimSurface":
        return trim_surface_body(shape, feature, sketches, planes)
    if kind == "splitSurface":
        return split_body(shape, {**feature, "keep": "both"})
    if kind == "extendSurface":
        return extend_surface_body(shape, feature)
    if kind == "surfaceFillet":
        return fillet_body(shape, {**feature, "edges": feature.get("edges", "all")})
    if kind == "surfaceChamfer":
        return chamfer_body(shape, {**feature, "edges": feature.get("edges", "all")})
    if kind == "offsetSurface":
        return offset_surface_body(shape, feature)
    if kind == "reverseNormal":
        return shape.Reversed()
    if kind == "stitch":
        return stitch_body(shape, feature)
    if kind == "unstitch":
        return unstitch_body(shape)
    if kind == "thicken":
        return thicken_sheet(
            shape, float(feature.get("thickness", 2)), feature.get("side", "outside")
        )
    if kind == "offsetFace":
        return offset_face_body(
            shape, feature.get("face", "top"), float(feature.get("distance", 1))
        )
    if kind == "replaceFace":
        (_, _, zmin), (_, _, zmax) = bbox(shape)
        face_name = feature.get("face", "top")
        target_z = float(feature.get("targetZ", zmax))
        distance = target_z - zmax if face_name == "top" else zmin - target_z
        return offset_face_body(shape, face_name, distance)
    if kind == "splitFace":
        return split_face_body(shape, feature)
    if kind == "edgeFlange":
        return edge_flange_feature_body(shape, feature, sheet_rule(design))
    if kind == "hem":
        return hem_body(shape, feature, sheet_rule(design))
    if kind == "bend":
        return bend_feature_body(shape, feature, sheet_rule(design))
    if kind == "contourFlange":
        return contour_flange_body(shape, feature, sheet_rule(design))
    if kind == "punch":
        return punch_body(shape, feature)
    raise ValueError(f"unknown feature kind: {kind}")


def recompute_shape(design):
    sketches = {f["id"]: f for f in design.get("features", []) if f.get("kind") == "sketch"}
    planes = construction_planes(design)
    shape = None
    states = []
    snapshots = {}
    for index, feature in enumerate(design.get("features", [])):
        if feature.get("kind") == "sketch":
            continue
        if feature.get("suppressed"):
            states.append({"featureId": feature["id"], "status": "suppressed"})
            continue
        snapshots[feature["id"]] = shape
        try:
            if feature.get("kind") == "untrimSurface":
                target = feature.get("targetFeatureId")
                if target not in snapshots or snapshots[target] is None:
                    raise ValueError("untrim target has no pre-trim body")
                shape = snapshots[target]
            elif feature.get("kind") == "unfold":
                shape = unfold_body(design, index, sketches)
            else:
                shape = apply_feature(shape, feature, sketches, planes, design)
            states.append({"featureId": feature["id"], "status": "ok"})
        except Exception as error:
            if shape is None:
                raise
            states.append(
                {"featureId": feature["id"], "status": "error", "message": str(error)}
            )
    if shape is None:
        raise ValueError("design has no solid feature")
    return shape, states


def tessellate(shape, deflection=0.2, angle_degrees=28.65):
    angle = max(0.01, min(90.0, float(angle_degrees))) * math.pi / 180.0
    BRepMesh_IncrementalMesh(shape, float(deflection), False, angle, True)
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
    # Sheet bodies have no volume: report the surface centroid.
    centre = (
        volume_props.CentreOfMass()
        if abs(volume_props.Mass()) > 1e-12
        else area_props.CentreOfMass()
    )
    inertia = volume_props.MatrixOfInertia()
    (xmin, ymin, zmin), (xmax, ymax, zmax) = bbox(shape)
    return {
        "volume": volume_props.Mass(),
        "area": area_props.Mass(),
        "centroid": [centre.X(), centre.Y(), centre.Z()],
        "inertia": [inertia.Value(1, 1), inertia.Value(2, 2), inertia.Value(3, 3)],
        "bbox": {"min": [xmin, ymin, zmin], "max": [xmax, ymax, zmax]},
    }


def body_properties(shape):
    """Per-body properties (parity section 4): a component compound
    splits into its solids (many bodies per component stay separate);
    a sheet body splits into shells, else the whole shape is one
    sheet. Compound order is the body order the document metadata
    reconciles against."""
    solids = subshapes(shape, TopAbs_SOLID)
    if solids:
        return [
            {"index": index, "kind": "solid", "mass": mass_properties(solid)}
            for index, solid in enumerate(solids)
        ]
    shells = subshapes(shape, TopAbs_SHELL)
    parts = shells if shells else [shape]
    return [
        {"index": index, "kind": "sheet", "mass": mass_properties(part)}
        for index, part in enumerate(parts)
    ]


def shape_result(shape, states=None, reference=None):
    positions, indices = tessellate(shape)
    return {
        "mesh": {"positions": positions, "indices": indices},
        "mass": mass_properties(shape),
        "bodies": body_properties(shape),
        "featureStates": states or [],
        "referenceGeometry": reference or [],
    }


STEP_SCHEMAS = {"AP203": "AP203", "AP214": "AP214IS", "AP242": "AP242DIS"}


def _srgb_to_linear(channel):
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def _hex_colour(hex_value):
    text = str(hex_value or "").lstrip("#")
    if len(text) != 6:
        return None
    try:
        rgb = [int(text[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    except ValueError:
        return None
    return Quantity_Color(
        _srgb_to_linear(rgb[0]),
        _srgb_to_linear(rgb[1]),
        _srgb_to_linear(rgb[2]),
        Quantity_TOC_RGB,
    )


def export_step_bodies(bodies, schema="AP214", assembly_name=None):
    """XCAF STEP: one labelled, coloured product per body under an
    assembly root when there are several (parity §1). The writer must
    exist before the schema static is set, or OCCT ignores it."""
    schema_value = STEP_SCHEMAS.get(str(schema or "AP214").upper())
    if schema_value is None:
        raise ValueError(f"unknown STEP schema: {schema} (use AP203, AP214 or AP242)")
    if not bodies:
        raise ValueError("STEP export has no bodies")
    app = XCAFApp_Application.GetApplication_s()
    doc = TDocStd_Document(TCollection_ExtendedString("MDTV-XCAF"))
    app.NewDocument(TCollection_ExtendedString("MDTV-XCAF"), doc)
    shape_tool = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    colour_tool = XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
    assembly = None
    if len(bodies) > 1 or assembly_name:
        assembly = shape_tool.NewShape()
        TDataStd_Name.Set_s(
            assembly, TCollection_ExtendedString(str(assembly_name or "Assembly"))
        )
    for body in bodies:
        label = shape_tool.AddShape(body["shape"], False)
        TDataStd_Name.Set_s(
            label, TCollection_ExtendedString(str(body.get("name") or "Body"))
        )
        colour = _hex_colour(body.get("color"))
        if colour is not None:
            colour_tool.SetColor(label, colour, XCAFDoc_ColorType.XCAFDoc_ColorSurf)
        if assembly is not None:
            shape_tool.AddComponent(assembly, label, TopLoc_Location())
    shape_tool.UpdateAssemblies()
    writer = STEPCAFControl_Writer()
    Interface_Static.SetCVal_s("write.step.schema", schema_value)
    Interface_Static.SetCVal_s("write.step.unit", "MM")
    if not writer.Transfer(doc, STEPControl_AsIs):
        raise ValueError("STEP export failed in kernel (transfer)")
    with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as tmp:
        path = tmp.name
    try:
        if writer.Write(path) != IFSelect_ReturnStatus.IFSelect_RetDone:
            raise ValueError("STEP export failed in kernel")
        with open(path, "rb") as fh:
            return base64.b64encode(fh.read()).decode("ascii")
    finally:
        os.unlink(path)


def export_step(shape, schema="AP214", name=None, color=None):
    return export_step_bodies(
        [{"shape": shape, "name": name or "Body", "color": color}], schema
    )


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



def import_iges(data_base64):
    raw = base64.b64decode(data_base64, validate=True)
    if len(raw) > 64 * 1024 * 1024:
        raise ValueError("IGES file exceeds 64 MB")
    with tempfile.NamedTemporaryFile(suffix=".iges", delete=False) as tmp:
        tmp.write(raw)
        path = tmp.name
    try:
        reader = IGESControl_Reader()
        if reader.ReadFile(path) != IFSelect_ReturnStatus.IFSelect_RetDone:
            raise ValueError("IGES import failed: unreadable file")
        reader.TransferRoots()
        shape = reader.OneShape()
        if shape is None or shape.IsNull():
            raise ValueError("IGES import produced no shape")
        return shape
    finally:
        os.unlink(path)


def export_iges(shape):
    Interface_Static.SetCVal_s("write.iges.unit", "MM")
    writer = IGESControl_Writer()
    writer.AddShape(shape)
    writer.ComputeModel()
    with tempfile.NamedTemporaryFile(suffix=".iges", delete=False) as tmp:
        path = tmp.name
    try:
        if not writer.Write(path):
            raise ValueError("IGES export failed in kernel")
        with open(path, "rb") as fh:
            return base64.b64encode(fh.read()).decode("ascii")
    finally:
        os.unlink(path)


def heal_shape(shape, tolerance):
    """ShapeFix pass: stitch free edges/shells within tolerance."""
    fixer = ShapeFix_Shape(shape)
    if tolerance:
        fixer.SetPrecision(float(tolerance))
    fixer.Perform()
    fixed = fixer.Shape()
    return fixed if fixed is not None and not fixed.IsNull() else shape


def mesh_shape(mesh, tolerance):
    """Sew stored triangles into a shell; solid when closed."""
    import struct

    positions_raw = base64.b64decode(mesh["positionsBase64"], validate=True)
    indices_raw = base64.b64decode(mesh["indicesBase64"], validate=True)
    positions = struct.unpack("<%df" % (len(positions_raw) // 4), positions_raw)
    indices = struct.unpack("<%dI" % (len(indices_raw) // 4), indices_raw)
    sewing = BRepBuilderAPI_Sewing(float(tolerance or 1e-4), True, True, True, False)
    for triangle in range(len(indices) // 3):
        points = []
        for corner in range(3):
            vertex = indices[triangle * 3 + corner] * 3
            points.append(
                gp_Pnt(positions[vertex], positions[vertex + 1], positions[vertex + 2])
            )
        wire_builder = BRepBuilderAPI_MakeWire()
        for corner in range(3):
            wire_builder.Add(
                BRepBuilderAPI_MakeEdge(points[corner], points[(corner + 1) % 3]).Edge()
            )
        sewing.Add(BRepBuilderAPI_MakeFace(wire_builder.Wire(), True).Face())
    sewing.Perform()
    shape = sewing.SewedShape()
    if shape is None or shape.IsNull():
        raise ValueError("mesh import produced no shape")
    # Closed shell -> solid so booleans/mass behave.
    explorer = TopExp_Explorer(shape, TopAbs_SHELL)
    if explorer.More():
        shell = TopoDS.Shell(explorer.Current())
        maker = BRepBuilderAPI_MakeSolid(shell)
        if maker.IsDone():
            solid = maker.Solid()
            props = GProp_GProps()
            BRepGProp.VolumeProperties_s(solid, props)
            if props.Mass() < 0:
                solid.Reverse()
            return solid
    return shape


def import_tool(feature):
    """Imported base feature (parity §1): STEP/IGES bytes re-read by
    OCCT, mesh triangles sewn; heal option runs ShapeFix/stitching."""
    tolerance = float(feature.get("stitchToleranceMm") or 0)
    fmt = feature.get("format")
    if fmt == "step":
        shape = import_step(feature["dataBase64"])
    elif fmt == "iges":
        shape = import_iges(feature["dataBase64"])
    elif feature.get("mesh"):
        return mesh_shape(feature["mesh"], tolerance or 1e-4)
    else:
        raise ValueError(f"import feature {feature.get('name')} has no geometry payload")
    if feature.get("healed"):
        shape = heal_shape(shape, tolerance)
    return shape


def assembly_placed(request):
    """Placed instance shapes (parity §8/§1): each definition recomputes
    once (cached), instances are placed by world matrix. Shared by the
    assembly analysis, STEP/IGES export and per-body tessellation."""
    cache = {}
    placed = []
    for instance in request.get("instances", []):
        definition_id = instance["definitionId"]
        if definition_id not in cache:
            design = {
                "features": instance.get("features", []),
                "sheetMetalRule": instance.get("sheetMetalRule"),
            }
            cache[definition_id] = recompute_shape(design)[0]
        m = instance["matrix"]
        trsf = gp_Trsf()
        trsf.SetValues(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11])
        shape = BRepBuilderAPI_Transform(cache[definition_id], trsf, True).Shape()
        placed.append((instance, shape))
    if not placed:
        raise ValueError("assembly has no component instances")
    return placed


def assembly_shape(request):
    """Assembly (parity §8): placed bodies join a compound — bodies stay
    separate so interference (common volume) and clearance (minimum
    distance) are exact kernel queries. Phantom instances render but
    are excluded from mass, interference and clearance."""
    placed = assembly_placed(request)
    builder = BRep_Builder()
    compound = TopoDS_Compound()
    builder.MakeCompound(compound)
    for _instance, shape in placed:
        builder.Add(compound, shape)
    instances = []
    total_volume = 0.0
    weighted = [0.0, 0.0, 0.0]
    for instance, shape in placed:
        mass = mass_properties(shape)
        instances.append({
            "instanceId": instance["instanceId"],
            "name": instance.get("name", instance["instanceId"]),
            "definitionId": instance["definitionId"],
            "phantom": bool(instance.get("phantom")),
            "matrix": instance["matrix"],
            "mass": mass,
            "bodies": body_properties(shape),
        })
        if not instance.get("phantom"):
            total_volume += mass["volume"]
            for axis in range(3):
                weighted[axis] += mass["centroid"][axis] * mass["volume"]
    interference = []
    clearances = []
    solid = [(i, s) for i, s in placed if not i.get("phantom")]
    for a_index in range(len(solid)):
        for b_index in range(a_index + 1, len(solid)):
            a_instance, a_shape = solid[a_index]
            b_instance, b_shape = solid[b_index]
            common = BRepAlgoAPI_Common(a_shape, b_shape).Shape()
            props = GProp_GProps()
            BRepGProp.VolumeProperties_s(common, props)
            if props.Mass() > 1e-6:
                interference.append({
                    "a": a_instance["instanceId"],
                    "b": b_instance["instanceId"],
                    "volume": props.Mass(),
                })
            distance = BRepExtrema_DistShapeShape(a_shape, b_shape)
            if distance.IsDone():
                clearances.append({
                    "a": a_instance["instanceId"],
                    "b": b_instance["instanceId"],
                    "distance": distance.Value(),
                })
    clearances.sort(key=lambda entry: entry["distance"])
    mass = mass_properties(compound)
    if total_volume > 1e-12:
        mass["volume"] = total_volume
        mass["centroid"] = [value / total_volume for value in weighted]
    return compound, {
        "instances": instances,
        "interference": interference,
        "clearances": clearances,
    }, mass


def handle(request):
    op = request.get("op")
    if op == "health":
        return {"kernel": "occt", "ok": True}
    if op == "recompute":
        shape, states = recompute_shape(request["design"])
        reference = reference_geometry(request["design"])
        if request.get("massOnly"):
            return {
                "mass": mass_properties(shape),
                "bodies": body_properties(shape),
                "featureStates": states,
                "referenceGeometry": reference,
            }
        return shape_result(shape, states, reference)
    if op == "assembly":
        shape, assembly, mass = assembly_shape(request)
        if request.get("massOnly"):
            return {"mass": mass, "featureStates": [], "referenceGeometry": [], "assembly": assembly}
        result = shape_result(shape)
        result["mass"] = mass
        result["assembly"] = assembly
        return result
    if op == "exportAssemblyStep":
        placed = assembly_placed(request)
        bodies = [
            {
                "shape": shape,
                "name": instance.get("name") or instance["instanceId"],
                "color": instance.get("color"),
            }
            for instance, shape in placed
        ]
        data = export_step_bodies(
            bodies, request.get("schema"), request.get("name") or "Assembly"
        )
        _compound, assembly, mass = assembly_shape(request)
        return {"dataBase64": data, "mass": mass, "assembly": assembly}
    if op == "exportStep":
        shape, _ = recompute_shape(request["design"])
        data = export_step(
            shape, request.get("schema"), request.get("name"), request.get("color")
        )
        return {"dataBase64": data, "mass": mass_properties(shape)}
    if op == "exportBodies":
        deflection = float(request.get("deflectionMm") or 0.2)
        angle = float(request.get("angleDegrees") or 28.65)
        if request.get("instances") is not None:
            placed = assembly_placed(request)
            entries = [
                {
                    "instanceId": instance["instanceId"],
                    "name": instance.get("name") or instance["instanceId"],
                    "definitionId": instance["definitionId"],
                    "phantom": bool(instance.get("phantom")),
                    "shape": shape,
                }
                for instance, shape in placed
            ]
        else:
            shape, _ = recompute_shape(request["design"])
            entries = [
                {
                    "instanceId": "__root__",
                    "name": request.get("name") or "Root body",
                    "definitionId": "__root__",
                    "phantom": False,
                    "shape": shape,
                }
            ]
        bodies = []
        for entry in entries:
            positions, indices = tessellate(entry["shape"], deflection, angle)
            bodies.append(
                {
                    "instanceId": entry["instanceId"],
                    "name": entry["name"],
                    "definitionId": entry["definitionId"],
                    "phantom": entry["phantom"],
                    "mesh": {"positions": positions, "indices": indices},
                    "mass": mass_properties(entry["shape"]),
                }
            )
        return {"bodies": bodies}
    if op == "importStep":
        shape = import_step(request["dataBase64"])
        if request.get("heal"):
            shape = heal_shape(shape, float(request.get("stitchToleranceMm") or 0))
        result = shape_result(shape)
        result["stepBase64"] = export_step(shape)
        return result
    if op == "importIges":
        shape = import_iges(request["dataBase64"])
        if request.get("heal"):
            shape = heal_shape(shape, float(request.get("stitchToleranceMm") or 0))
        result = shape_result(shape)
        result["igesBase64"] = export_iges(shape)
        return result
    if op == "exportIges":
        if request.get("instances") is not None:
            placed = assembly_placed(request)
            builder = BRep_Builder()
            compound = TopoDS_Compound()
            builder.MakeCompound(compound)
            for _instance, placed_shape in placed:
                builder.Add(compound, placed_shape)
            return {
                "dataBase64": export_iges(compound),
                "mass": mass_properties(compound),
            }
        shape, _ = recompute_shape(request["design"])
        return {"dataBase64": export_iges(shape), "mass": mass_properties(shape)}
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

export function scriptTemplate(kind: string): { name: string; source: string } {
  switch (kind) {
    case 'panel':
      return {
        name: 'panel_template.py',
        source:
          'import bpy\n\n\nclass VIEW3D_PT_hello(bpy.types.Panel):\n    bl_label = "Hello Panel"\n    bl_idname = "VIEW3D_PT_hello"\n    bl_space_type = "VIEW_3D"\n    bl_region_type = "UI"\n\n    def draw(self, context):\n        print("drawing", self.bl_label)\n\n\nbpy.utils.register_class(VIEW3D_PT_hello)\n',
      };
    case 'addon':
      return {
        name: 'addon_template.py',
        source:
          'bl_info = {\n    "name": "My Add-on",\n    "author": "Dockflow",\n    "version": (1, 0, 0),\n    "blender": (4, 2, 0),\n    "category": "Object",\n}\n\nimport bpy\n\n\ndef register():\n    print("registered", bl_info["name"])\n\n\ndef unregister():\n    print("unregistered", bl_info["name"])\n\n\nregister()\n',
      };
    case 'driverFunction':
      return {
        name: 'driver_template.py',
        source:
          'import bpy\nimport math\n\n\ndef wave(frame, amplitude=1.0):\n    return amplitude * math.sin(frame * 0.1)\n\n\nbpy.app.driver_namespace["wave"] = wave\nprint(wave(10))\n',
      };
    case 'customNode':
      return {
        name: 'custom_node_template.py',
        source:
          'import bpy\n\n\nclass MyCustomNode(bpy.types.Node):\n    bl_idname = "MyCustomNode"\n    bl_label = "My Custom Node"\n    strength = bpy.props.FloatProperty(name="Strength", default=0.5, min=0.0, max=1.0)\n\n\nbpy.utils.register_class(MyCustomNode)\n',
      };
    case 'gizmo':
      return {
        name: 'gizmo_template.py',
        source:
          'import bpy\n\n\nclass VIEW3D_GGT_hello(bpy.types.GizmoGroup):\n    bl_idname = "VIEW3D_GGT_hello"\n    bl_label = "Hello Gizmo"\n    bl_space_type = "VIEW_3D"\n    bl_region_type = "WINDOW"\n\n\nbpy.utils.register_class(VIEW3D_GGT_hello)\n',
      };
    case 'keymap':
      return {
        name: 'keymap_template.py',
        source:
          'import bpy\n\nkm = bpy.context.window_manager.keyconfigs.addon.keymaps.new(name="3D View", space_type="VIEW_3D")\nkmi = km.keymap_items.new("object.simple_operator", type="F", value="PRESS")\nprint("bound", kmi.type, "to", kmi.idname)\n',
      };
    default:
      return {
        name: 'operator_template.py',
        source:
          'import bpy\n\n\nclass OBJECT_OT_simple_operator(bpy.types.Operator):\n    bl_idname = "object.simple_operator"\n    bl_label = "Simple Operator"\n    bl_options = {"REGISTER", "UNDO"}\n    amount = bpy.props.FloatProperty(name="Amount", default=1.0, min=0.0, max=10.0)\n\n    @classmethod\n    def poll(cls, context):\n        return context.active_object is not None\n\n    def execute(self, context):\n        context.active_object.location[2] += self.amount\n        return {"FINISHED"}\n\n\nbpy.utils.register_class(OBJECT_OT_simple_operator)\n',
      };
  }
}

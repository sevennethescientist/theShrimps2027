"""Optional maintainer tool. Runtime does not require Python. Requires Pillow."""
from pathlib import Path
import xml.etree.ElementTree as E
from PIL import Image
from io import BytesIO
import base64
root=Path(__file__).resolve().parents[1]/'assets'
E.register_namespace('', 'http://www.w3.org/2000/svg')
E.register_namespace('xlink','http://www.w3.org/1999/xlink')
for name in ['seahorse_mockup','shrimp_mockup']:
 tree=E.parse(root/(name+'.svg'))
 for node in tree.getroot().iter():
  for key,value in list(node.attrib.items()):
   if key.endswith('href') and value.startswith('data:image/png;base64,'):
    image=Image.open(BytesIO(base64.b64decode(value.split(',',1)[1]))).convert('RGBA')
    image.thumbnail((512,512),Image.Resampling.LANCZOS)
    out=BytesIO();image.save(out,format='PNG',optimize=True)
    node.set(key,'data:image/png;base64,'+base64.b64encode(out.getvalue()).decode())
 target=root/'optimized'/('seahorse.svg' if name.startswith('seahorse') else 'shrimp.svg')
 tree.write(target,encoding='utf-8',xml_declaration=True)
 print(target.name,round(target.stat().st_size/1024),'KiB')

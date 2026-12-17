#!/usr/bin/env python3
"""Read-only inspect native inline initialization scripts and homepage stylesheet tags."""
import re,html,json,urllib.request
u='https://ptscps.com.vn/'
req=urllib.request.Request(u,headers={"User-Agent":"PTSCPS-Public-Inline-Source-Diagnostic/1.0","Cache-Control":"no-cache"})
with urllib.request.urlopen(req,timeout=55) as f:data=f.read(1900000).decode('utf-8','replace')
print('INLINE_AUDIT_HTML',json.dumps({"bytes":len(data),"has_native":'<sr7-module' in data,"has_light":'ptscps-light-slider' in data}))
for i,match in enumerate(re.finditer(r'<script\b[^>]*>([\s\S]*?)</script>',data,re.I)):
 tag=match.group(0);body=match.group(1)
 if any(x in body for x in ('getElementsByTagName','SR7_1_1','SR7','RevSlider','revslider','tpj','RS_MODULES','revapi')):
  snippet=body.strip()[:1800]
  print('INLINE_AUDIT_SCRIPT',json.dumps({"index":i,"tag":tag[:300],"len":len(body),"snippet":snippet},ensure_ascii=False)[:2500])
for m in re.finditer(r'<link\b[^>]*rel=["\']stylesheet["\'][^>]*>',data,re.I):
 tag=m.group(0)
 if any(x in tag for x in ("elementor-home-widgets","elementor-icons-frontend","revslider")):
  print('INLINE_AUDIT_CSS',tag[:700])

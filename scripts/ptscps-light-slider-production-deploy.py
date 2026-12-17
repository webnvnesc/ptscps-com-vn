#!/usr/bin/env python3
"""FTPS deployment of the lightweight slider plugin and reversible MU bridge.
No WordPress data manipulation. Admin migration/cutover uses authenticated WP UI.
"""
import ftplib,hashlib,io,json,os,uuid
from pathlib import Path
from urllib.parse import urlsplit
ROOT="/domains/ptscps.com.vn/public_html"
PLUG=ROOT+"/wp-content/plugins/ptscps-light-slider"
MU=ROOT+"/wp-content/mu-plugins/ptscps-light-slider-production-bridge.php"
STATE=Path("ptscps-light-slider-deploy-state.json")
SOURCES=[
 ("prototype/ptscps-light-slider/ptscps-light-slider.php",PLUG+"/ptscps-light-slider.php"),
 ("prototype/ptscps-light-slider/assets/slider.css",PLUG+"/assets/slider.css"),
 ("prototype/ptscps-light-slider/assets/slider.js",PLUG+"/assets/slider.js"),
 ("prototype/ptscps-light-slider/assets/admin.js",PLUG+"/assets/admin.js"),
 ("deploy/ptscps-light-slider-production-bridge.php",MU)
]
def sha(b):return hashlib.sha256(b).hexdigest()
def connect():
 raw=os.environ["FTP_SERVER"]
 u=urlsplit(raw if "://" in raw else "//"+raw)
 f=ftplib.FTP_TLS(timeout=35);f.connect(u.hostname,u.port or 21,timeout=35);f.auth()
 f.login(os.environ["FTP_USERNAME"],os.environ["FTP_PASSWORD"]);f.prot_p();f.set_pasv(True)
 f.cwd(ROOT)
 entries={s.rstrip("/").split("/")[-1] for s in f.nlst()}
 if not {"wp-content","wp-admin","wp-includes","index.php"}.issubset(entries):raise RuntimeError("Wrong WP root")
 return f
def maybe(f,p):
 out=bytearray()
 try:f.retrbinary("RETR "+p,out.extend)
 except ftplib.error_perm as e:
  if str(e).startswith("550"):return None
  raise
 return bytes(out)
def put(f,target,data):
 temp=target+"."+uuid.uuid4().hex[:8]+".tmp"
 f.storbinary("STOR "+temp,io.BytesIO(data))
 if sha(maybe(f,temp) or b"")!=sha(data):raise RuntimeError("Staged checksum wrong "+target)
 if maybe(f,target) is not None:raise RuntimeError("Refusing overwrite "+target)
 f.rename(temp,target)
 if sha(maybe(f,target) or b"")!=sha(data):raise RuntimeError("Live checksum wrong "+target)
def mkdir_once(f,p):
 try:f.mkd(p);return True
 except ftplib.error_perm as e:
  if not str(e).startswith("550"):raise
  f.cwd(p);f.cwd(ROOT);return False
def persist(state):STATE.write_text(json.dumps(state,indent=2))
def deploy():
 state={"key":"ptscps-light-slider-prod-20261217","files":[],"directories":[],"existing":[]}
 persist(state)
 f=connect()
 try:
  for p in [PLUG,PLUG+"/assets"]:
   if mkdir_once(f,p):state["directories"].append(p);persist(state)
  for origin,dest in SOURCES:
   data=Path(origin).read_bytes()
   if len(data)<80:raise RuntimeError("Unexpectedly short "+origin)
   existing=maybe(f,dest)
   if existing is not None:
    if sha(existing)!=sha(data):raise RuntimeError("Existing file has different checksum: "+dest)
    state["existing"].append(dest)
   else:
    put(f,dest,data)
    state["files"].append({"target":dest,"sha":sha(data),"bytes":len(data)})
   persist(state)
   print("LIGHT_SLIDER_FTPS_FILE "+json.dumps({"target":dest,"bytes":len(data),"sha":sha(data),"new":existing is None}),flush=True)
  print("LIGHT_SLIDER_FTPS_DEPLOY_OK "+json.dumps({"fileCount":len(SOURCES),"created":len(state["files"])}),flush=True)
 finally:
  try:f.quit()
  except: f.close()
def rollback():
 if not STATE.exists():
  print("LIGHT_SLIDER_FTPS_ROLLBACK_NO_STATE");return
 state=json.loads(STATE.read_text())
 if state.get("key")!="ptscps-light-slider-prod-20261217":raise RuntimeError("Wrong rollback key")
 f=connect()
 try:
  # Remove bridge FIRST: instantly restore old Elementor/SR7 code path.
  for row in reversed(state["files"]):
   current=maybe(f,row["target"])
   if current is None:continue
   if sha(current)!=row["sha"]:raise RuntimeError("Rollback collision: "+row["target"])
   f.delete(row["target"]);print("LIGHT_SLIDER_FTPS_REMOVED "+row["target"],flush=True)
  for p in reversed(state["directories"]):
   try:f.rmd(p)
   except ftplib.error_perm:pass
  print("LIGHT_SLIDER_FTPS_ROLLBACK_OK",flush=True)
 finally:
  try:f.quit()
  except:f.close()
if __name__=="__main__":
 import sys
 if len(sys.argv)!=2 or sys.argv[1] not in ("deploy","rollback"):raise SystemExit("deploy | rollback")
 {"deploy":deploy,"rollback":rollback}[sys.argv[1]]()

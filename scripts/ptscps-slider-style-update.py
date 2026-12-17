#!/usr/bin/env python3
"""Guarded in-place update of PTSCPS lightweight slider files.
Back up existing bytes locally and restore on failure; no CMS data writes.
"""
import ftplib, hashlib, io, json, os, pathlib, sys, uuid
from urllib.parse import urlsplit
ROOT="/domains/ptscps.com.vn/public_html"
MAPPING={
 "prototype/ptscps-light-slider/ptscps-light-slider.php":ROOT+"/wp-content/plugins/ptscps-light-slider/ptscps-light-slider.php",
 "prototype/ptscps-light-slider/assets/slider.css":ROOT+"/wp-content/plugins/ptscps-light-slider/assets/slider.css",
 "prototype/ptscps-light-slider/assets/slider.js":ROOT+"/wp-content/plugins/ptscps-light-slider/assets/slider.js",
 "deploy/ptscps-light-slider-production-bridge.php":ROOT+"/wp-content/mu-plugins/ptscps-light-slider-production-bridge.php",
}
BACKUP=pathlib.Path("ptscps-slider-style-backup")
def sha(x): return hashlib.sha256(x).hexdigest()
def connect():
 raw=os.environ["FTP_SERVER"]; u=urlsplit(raw if "://" in raw else "//"+raw)
 f=ftplib.FTP_TLS(timeout=35);f.connect(u.hostname,u.port or 21,timeout=35)
 f.auth();f.login(os.environ["FTP_USERNAME"],os.environ["FTP_PASSWORD"]);f.prot_p();f.set_pasv(True)
 f.cwd(ROOT)
 names={x.rstrip("/").split("/")[-1] for x in f.nlst()}
 if not {"wp-content","wp-admin","wp-includes","index.php"}.issubset(names):raise RuntimeError("Unexpected WordPress root")
 return f
def read(f,p):
 chunks=[];f.retrbinary("RETR "+p,chunks.append)
 return b"".join(chunks)
def write(f,p,data):
 stage=p+"."+uuid.uuid4().hex[:8]+".tmp"
 f.storbinary("STOR "+stage,io.BytesIO(data))
 if sha(read(f,stage))!=sha(data):raise RuntimeError("Staging SHA failure")
 # Target exists; for this maintenance the existing file is known and backed up.
 try:
  f.delete(p)
  f.rename(stage,p)
 except Exception:
  try:f.delete(stage)
  except Exception:pass
  raise
 if sha(read(f,p))!=sha(data):raise RuntimeError("Live SHA failure")
def deploy():
 BACKUP.mkdir(exist_ok=True)
 f=connect()
 try:
  manifest=[]
  for index,(src,dst) in enumerate(MAPPING.items()):
   old=read(f,dst); new=pathlib.Path(src).read_bytes()
   backup=BACKUP/("old-"+str(index)+".bin")
   backup.write_bytes(old)
   manifest.append({"dst":dst,"file":backup.name,"old":sha(old),"new":sha(new)})
  (BACKUP/"manifest.json").write_text(json.dumps(manifest,indent=2))
  for item,(src,dst) in zip(manifest,MAPPING.items()):
   if item["old"]!=item["new"]:
    write(f,dst,pathlib.Path(src).read_bytes())
   print("PTSCPS_SLIDER_UPDATED "+json.dumps({"file":dst,"newSha":item["new"]}),flush=True)
 finally:f.quit()
def rollback():
 manifest_file=BACKUP/"manifest.json"
 if not manifest_file.exists():return
 manifest=json.loads(manifest_file.read_text())
 f=connect()
 try:
  for item in reversed(manifest):
   old=(BACKUP/item["file"]).read_bytes()
   if sha(old)!=item["old"]:raise RuntimeError("Corrupted backup")
   current=read(f,item["dst"])
   if sha(current)==item["old"]:continue
   if sha(current)!=item["new"]:raise RuntimeError("External change detected, refusing rollback "+item["dst"])
   write(f,item["dst"],old)
   print("PTSCPS_SLIDER_ROLLBACK "+item["dst"],flush=True)
 finally:f.quit()
if __name__=="__main__":
 {"deploy":deploy,"rollback":rollback}[sys.argv[1]]()

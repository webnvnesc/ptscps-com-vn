#!/usr/bin/env python3
"""Deploy exactly three native customer carousel assets through FTPS.
No WordPress DB/editor mutation. Checksum-gated rollback of only this release.
"""
import ftplib,io,hashlib,json,os,uuid,pathlib,sys,time,socket
from urllib.parse import urlsplit
ROOT='/domains/ptscps.com.vn/public_html'
FILES=['ptscps-customer-native.php','ptscps-customer-native.css','ptscps-customer-native.js']
DIR=ROOT+'/wp-content/mu-plugins/'
STATE=pathlib.Path('ptscps-customer-native-release-state.json')
def sha(x):return hashlib.sha256(x).hexdigest()
def connect():
  raw=os.environ['FTP_SERVER'];u=urlsplit(raw if '://' in raw else '//'+raw)
  f=None
  for attempt in range(3):
    try:
      f=ftplib.FTP_TLS(timeout=35);f.connect(u.hostname,u.port or 21,timeout=35)
      f.auth();f.login(os.environ['FTP_USERNAME'],os.environ['FTP_PASSWORD']);f.prot_p();f.set_pasv(True)
      break
    except (TimeoutError, socket.timeout, OSError, ftplib.Error) as e:
      print('CUSTOMER_NATIVE_FTPS_RETRY '+str(attempt+1)+' '+type(e).__name__,flush=True)
      try:f.close()
      except Exception:pass
      if attempt==2:raise
      time.sleep(5)
  f.cwd(ROOT)
  if not {'wp-content','wp-admin','wp-includes','index.php'}.issubset({x.rstrip('/').split('/')[-1] for x in f.nlst()}):raise RuntimeError('Wrong WordPress root')
  return f
def read(f,path):
  b=bytearray()
  try:f.retrbinary('RETR '+path,b.extend)
  except ftplib.error_perm as e:
    if str(e).startswith('550'):return None
    raise
  return bytes(b)
def deploy():
  f=connect()
  try:
    rows=[]
    for file in FILES:
      target=DIR+file;original=read(f,target);data=pathlib.Path('deploy',file).read_bytes()
      if original is not None: raise RuntimeError('Refusing to overwrite preexisting '+target)
      rows.append({'path':target,'new_sha':sha(data),'bytes':len(data)})
    STATE.write_text(json.dumps(rows,indent=2))
    # Install JS/CSS before PHP so visitors never see the bridge without assets.
    for row in sorted(rows,key=lambda r:r['path'].endswith('.php')):
      data=pathlib.Path('deploy',row['path'].split('/')[-1]).read_bytes()
      temp=row['path']+'.'+uuid.uuid4().hex[:8]+'.tmp'
      f.storbinary('STOR '+temp,io.BytesIO(data))
      if sha(read(f,temp) or b'')!=sha(data):raise RuntimeError('staging hash')
      if read(f,row['path']) is not None:raise RuntimeError('new file collision')
      f.rename(temp,row['path'])
      if sha(read(f,row['path']) or b'')!=sha(data):raise RuntimeError('live hash')
      print('CUSTOMER_NATIVE_WRITTEN '+json.dumps({'path':row['path'],'sha':row['new_sha']}),flush=True)
  finally:f.quit()
def rollback():
  if not STATE.exists():return
  f=connect()
  try:
    for row in sorted(json.loads(STATE.read_text()),key=lambda r:not r['path'].endswith('.php')):
      data=read(f,row['path'])
      if data is None:continue
      if sha(data)!=row['new_sha']:raise RuntimeError('External file changed '+row['path'])
      f.delete(row['path'])
      print('CUSTOMER_NATIVE_REMOVED '+row['path'],flush=True)
  finally:f.quit()
if __name__=='__main__':
  {'deploy':deploy,'rollback':rollback}[sys.argv[1]]()

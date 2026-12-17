#!/usr/bin/env python3
"""One-file guarded FTPS install of seasonal banner visibility MU plugin; reversible."""
import ftplib,io,json,hashlib,os,uuid,pathlib,sys,time,socket
from urllib.parse import urlsplit
ROOT='/domains/ptscps.com.vn/public_html'
FILE='deploy/ptscps-seasonal-banner-visibility.php'
TARGET=ROOT+'/wp-content/mu-plugins/ptscps-seasonal-banner-visibility.php'
STATE=pathlib.Path('seasonal-banner-release-state.json')
def sha(b):return hashlib.sha256(b).hexdigest()
def conn():
 raw=os.environ['FTP_SERVER'];u=urlsplit(raw if '://' in raw else '//'+raw)
 for attempt in range(3):
  f=None
  try:
   f=ftplib.FTP_TLS(timeout=35);f.connect(u.hostname,u.port or 21,timeout=35)
   f.auth();f.login(os.environ['FTP_USERNAME'],os.environ['FTP_PASSWORD']);f.prot_p();f.set_pasv(True)
   f.cwd(ROOT)
   names={x.rstrip('/').split('/')[-1] for x in f.nlst()}
   if not {'wp-content','wp-admin','wp-includes','index.php'}.issubset(names):raise RuntimeError('Invalid WP root')
   return f
  except (OSError,ftplib.Error) as e:
   if f:
    try:f.close()
    except Exception:pass
   print('FTPS_ATTEMPT '+str(attempt+1)+' '+type(e).__name__,flush=True)
   if attempt==2:raise
   time.sleep(5)
def read(f,path):
 b=bytearray()
 try:f.retrbinary('RETR '+path,b.extend)
 except ftplib.error_perm as e:
  if str(e).startswith('550'):return None
  raise
 return bytes(b)
def deploy():
 f=conn()
 try:
  if read(f,TARGET) is not None:raise RuntimeError('Target already exists, refusing overwrite')
  data=pathlib.Path(FILE).read_bytes();state={'path':TARGET,'sha':sha(data)}
  STATE.write_text(json.dumps(state,indent=2))
  stage=TARGET+'.'+uuid.uuid4().hex[:8]+'.tmp'
  f.storbinary('STOR '+stage,io.BytesIO(data))
  if sha(read(f,stage) or b'')!=state['sha']:raise RuntimeError('Staging checksum mismatch')
  if read(f,TARGET) is not None:raise RuntimeError('Unexpected existing file')
  f.rename(stage,TARGET)
  if sha(read(f,TARGET) or b'')!=state['sha']:raise RuntimeError('Production checksum mismatch')
  print('SEASONAL_BANNER_DEPLOYED '+json.dumps(state),flush=True)
 finally:f.quit()
def rollback():
 if not STATE.exists():return
 state=json.loads(STATE.read_text());f=conn()
 try:
  data=read(f,state['path'])
  if data is None:return
  if sha(data)!=state['sha']:raise RuntimeError('File changed, refusing rollback')
  f.delete(state['path'])
  print('SEASONAL_BANNER_ROLLBACK_OK',flush=True)
 finally:f.quit()
if __name__=='__main__':{'deploy':deploy,'rollback':rollback}[sys.argv[1]]()

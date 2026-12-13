import numpy as np, trimesh, json
H=1.77
L=json.load(open('/tmp/b3d/land2.json')); F=np.load('/tmp/b3d/F2.npy'); fs=L['s0']; cx=L['fc']; ft=L['ft']
Z=np.load('/tmp/b3d/uvmesh.npz'); v=Z['P']; F_=Z['idx']; uv=Z['uv']; n=len(v)
m=trimesh.Trimesh(v,F_,process=False)
fh=F.shape[0]
def segs(row):
    d=np.diff(np.concatenate([[0],row.astype(int),[0]])); s=np.where(d==1)[0]; e=np.where(d==-1)[0]; return list(zip(s,e))
ya=L['armpit']+0.06; yc=0.80
# part per vertex: arm / leg / torso / head
part=np.empty(n,object)
armin=((L['armL'][1]-cx)*fs, (L['armR'][0]-cx)*fs)  # inner edges of arms (x)
for i,(x,y,z) in enumerate(v):
    if y>1.50: part[i]='head'; continue
    if y<yc: 
        # below crotch: arm if far out
        part[i]='arm' if abs(x)>0.17 else 'leg'; continue
    if y>ya-0.01:
        part[i]='arm' if (x<armin[0]+0.004 or x>armin[1]-0.004) else 'torso'; continue
    r=F[min(fh-1,max(0,int(ft+(H-y)/fs)))]; sg=segs(r)
    px=x/fs+cx; tag='torso'
    for s,e in sg:
        c=((s+e)/2-cx)*fs
        if s-3<=px<=e+3 and abs(c)>0.11*H and (e-s)*fs<0.085*H: tag='arm'
    part[i]=tag
lab=np.array(['neutral']*n,object)
# arm local centre per height bin
def bins(mask,key):
    idx=np.where(mask)[0]; b=np.round(v[idx,1]/0.02).astype(int); out={}
    for bb in np.unique(b): out[bb]=np.median(v[idx[b==bb],key])
    return out
armz=bins(part=='arm',2)
legz={}
for side in (1,-1):
    msk=(part=='leg')&(np.sign(v[:,0])==side); legz[side]=(bins(msk,2),bins(msk,0))
elbow=ya-0.20; wrist=ya-0.42
for i,(x,y,z) in enumerate(v):
    p=part[i]; ax=abs(x)
    if p=='arm':
        zc=armz.get(int(round(y/0.02)),0); dz=z-zc
        if y>ya-0.03:
            lab[i]='schultern' if dz>0.018 else ('delt_hinten' if dz<-0.018 else 'delt_seite')
        elif y>elbow: lab[i]='bizeps' if dz>0 else 'trizeps'
        elif y>wrist: lab[i]='unterarme'
    elif p=='leg':
        side=1 if x>=0 else -1; zc=legz[side][0].get(int(round(y/0.02)),0); xc=legz[side][1].get(int(round(y/0.02)),side*0.09)
        dz=z-zc; inner=(abs(x)<abs(xc)-0.03)
        if y>yc-0.07 and dz<0: lab[i]='gluteus'
        elif y>yc-0.36:
            if inner and abs(dz)<0.04: lab[i]='adduktoren'
            else: lab[i]='quads' if dz>0 else 'hamstrings'
        elif y>yc-0.62 and dz<0.0 and y<yc-0.40: lab[i]='waden'
    elif p=='torso':
        if z>0:
            if 1.19+0.45*ax<y<1.43 and ax<0.17: lab[i]='brust'
            elif 0.90<y<=1.19+0.45*ax and ax<0.105: lab[i]='bauch'
        else:
            if y>1.40 and ax<0.15: lab[i]='trapez'
            elif y>1.10: lab[i]='ruecken'
            elif y>0.97: lab[i]='lrs' if ax<0.07 else 'ruecken'
            elif y>yc-0.02: lab[i]='gluteus'
    elif p=='head':
        if z<0 and y<1.56 and ax<0.13: lab[i]='trapez'
# smooth labels over mesh neighbours
from collections import Counter
mm=trimesh.Trimesh(v,F_,process=True); key=np.round(v,5); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
nbm=mm.vertex_neighbors; mk=np.round(mm.vertices,5); _,inv2=np.unique(mk,axis=0,return_inverse=True); inv2=inv2.ravel()
rep={}
for i,g in enumerate(inv2): rep[g]=i
nb=[[ j2 for j in nbm[rep[inv[i]]] for j2 in [j] ] for i in range(n)]
map_m_to_v={}
for i in range(n): map_m_to_v.setdefault(rep[inv[i]],i)
nb=[[map_m_to_v[j] for j in nbm[rep[inv[i]]]] for i in range(n)]
for it in range(3):
    new=lab.copy()
    for i in range(n):
        c=Counter(lab[j] for j in nb[i]); c[lab[i]]+=1; new[i]=c.most_common(1)[0][0]
    lab=new
# face labels by majority
fl=lab[F_]
from collections import Counter
flab=np.array([Counter(r).most_common(1)[0][0] for r in fl],object)
names=sorted(set(flab)); print(Counter(flab))
order=np.argsort(np.array([names.index(x) for x in flab]),kind='stable')
faces=F_[order]; flab=flab[order]
groups=[]; 
for nm in names:
    ix=np.where(flab==nm)[0]; groups.append([nm,int(ix[0]*3),int(len(ix)*3)])
# quantize
lo=v.min(0); hi=v.max(0); q=np.round((v-lo)/(hi-lo)*65535).astype('<u2')
vn=m.vertex_normals
import struct
meta={'n':n,'lo':lo.round(5).tolist(),'hi':hi.round(5).tolist(),'groups':groups,'faces':len(faces)}
mj=json.dumps(meta).encode(); mj+=b' '*((4-len(mj)%4)%4)
quv=np.round(uv*65535).astype('<u2')
blob=struct.pack('<4sI',b'SATZ',len(mj))+mj+q.tobytes()+quv.tobytes()+faces.astype('<u2').tobytes()
open('/tmp/b3d/body.bin','wb').write(blob); print('bin bytes',len(blob),'verts',n)
# preview json with colors
pal={'neutral':(.8,.8,.8)}; import colorsys
for k,nm in enumerate([x for x in names if x!='neutral']): pal[nm]=colorsys.hsv_to_rgb(k/ (len(names)-1),0.65,0.95)
vc=np.zeros((n,3)); 
for nm in names: 
    for f in faces[flab==nm]: vc[f]=pal[nm]
json.dump({'v':v.round(4).flatten().tolist(),'f':faces.flatten().tolist(),'uv':uv.round(5).flatten().tolist(),'groups':groups},open('/tmp/b3d/mesh.json','w'))

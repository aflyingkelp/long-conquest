# Renders art/terrain.jpg, art/night.jpg and art/water.png in the same projection as the map.
# Source imagery: three-globe example textures (NASA Blue Marble, night lights and topography).
import json,sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage
import os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art','')
src='node_modules/three-globe/example/img/'
info=json.load(open('rings.json'));k=info['scale'];tx,ty=info['translate']
W,H=1000,560
def lonlat(s):
    w,h=W*s,H*s
    X,Y=np.meshgrid((np.arange(w,dtype=np.float32)+.5)/s,(np.arange(h,dtype=np.float32)+.5)/s)
    x=(X-tx)/k; y=(ty-Y)/k
    phi=y.copy()
    for _ in range(12):
        p2=phi*phi;p4=p2*p2
        fy=phi*(1.007226+p2*(0.015085+p4*(-0.044475+0.028874*p2-0.005916*p4)))-y
        dy=1.007226+p2*(0.015085*3+p4*(-0.044475*7+0.028874*9*p2-0.005916*11*p4))
        phi=np.clip(phi-fy/dy,-1.6,1.6)
    p2=phi*phi;p4=p2*p2
    lam=x/(0.8707-0.131979*p2+p4*(-0.013791+p4*(0.003971*p2-0.001529*p4)))
    inside=(np.abs(phi)<=np.pi/2+1e-3)&(np.abs(lam)<=np.pi)
    return np.degrees(lam),np.degrees(phi),inside
def sample(img,lon,lat):
    a=np.asarray(img,dtype=np.float32)
    r=(90-lat)/180*a.shape[0]-.5;c=(lon+180)/360*a.shape[1]-.5
    f=lambda ch:ndimage.map_coordinates(ch,[r,c],order=1,mode='grid-wrap')
    return f(a) if a.ndim==2 else np.dstack([f(a[...,i]) for i in range(a.shape[2])])
def noise(shape,cell,seed):
    rng=np.random.default_rng(seed);h,w=shape
    small=rng.random((h//cell+3,w//cell+3)).astype(np.float32)
    return ndimage.zoom(small,cell,order=3)[:h,:w]-.5
# terrain at 4 px per map unit
S=4;lon,lat,inside=lonlat(S)
col=sample(Image.open(src+'earth-blue-marble.jpg').convert('RGB'),lon,lat)
el=sample(Image.open(src+'earth-topology.png').convert('L'),lon,lat)/255
el=ndimage.gaussian_filter(el,1.2)
rough=np.clip(ndimage.gaussian_filter(np.hypot(*np.gradient(el)),6)*140,0,1)
crag=sum(noise(el.shape,c,c)*w for c,w in ((3,.35),(7,.65),(17,1.0)))
relief=el*120+crag*rough*3.2+noise(el.shape,2,9)*.25
gy,gx=np.gradient(relief)
nz=1/np.sqrt(gx*gx+gy*gy+1);shade=(-gx*-.62+-gy*-.62+.48)*nz   # light from the north-west
shade=np.clip(1+(shade-.48)*.85,.5,1.55)
lum=col@np.array([.3,.59,.11],dtype=np.float32)
col=lum[...,None]+(col-lum[...,None])*1.18
col=255*np.clip(col/255,0,1)**.82
col=col*shade[...,None]+np.clip(el-.42,0,1)[...,None]*150*(shade[...,None]**2)
col=col+noise(el.shape,2,4)[...,None]*9+noise(el.shape,9,5)[...,None]*8
Image.fromarray(np.clip(col,0,255).astype(np.uint8)).save(OUT+'terrain.jpg',quality=80,optimize=True,progressive=True)
# city lights
lon,lat,inside=lonlat(2)
n=sample(Image.open(src+'earth-night.jpg').convert('L'),lon,lat)
n=np.clip((n-28)/90,0,1)**1.1*inside
glow=ndimage.gaussian_filter(n,2.2)
night=np.dstack([np.clip(n*255+glow*190,0,255),np.clip(n*205+glow*140,0,255),np.clip(n*120+glow*55,0,255)])
Image.fromarray(night.astype(np.uint8)).save(OUT+'night.jpg',quality=78,optimize=True)
# water data: R distance to coast, G inside the globe, B land
s=2;mask=Image.new('L',(W*s*2,H*s*2),0);d=ImageDraw.Draw(mask)
for r in info['rings']:
    if len(r)>2:d.polygon([(x*s*2,y*s*2) for x,y in r],fill=255)
land=np.asarray(mask.resize((W*s,H*s),Image.LANCZOS),dtype=np.float32)/255
dist=ndimage.distance_transform_edt(land<.5)/s
R=np.clip(dist/48,0,1);R=np.sqrt(R)*255
_,_,inside=lonlat(2)
G=np.asarray(Image.fromarray((inside*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)))
Image.fromarray(np.dstack([R,G,land*255]).astype(np.uint8)).save(OUT+'water.png',optimize=True)

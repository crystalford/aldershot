import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;D=66.0;N=int(D*SR);rng=np.random.default_rng(7)
def bp(x,lo,hi,o=2): 
    s=butter(o,[lo,hi],'band',fs=SR,output='sos') if lo and hi else butter(o,hi or lo,'low' if hi else 'high',fs=SR,output='sos'); return sosfilt(s,x)
def env(n,a,d): 
    t=np.arange(n)/SR;return np.clip(t/a,0,1)*np.exp(-np.clip(t-a,0,None)/d)
def ns(d): return rng.standard_normal(int(d*SR))
dry=np.zeros((N,2));wet=np.zeros((N,2));bed=np.zeros((N,2))
def put(b,x,t,g=1,p=0):
    i=int(t*SR);x=x[:max(0,N-i)] if i>=0 else x[-i:];i=max(i,0)
    b[i:i+len(x),0]+=x*g*np.cos((p+1)*np.pi/4);b[i:i+len(x),1]+=x*g*np.sin((p+1)*np.pi/4)
def ramp(pts):
    x=np.array(pts);return np.interp(np.arange(N)/SR,x[:,0],x[:,1])
m2f=lambda m:440*2**((m-69)/12)
# --- the pad: slow chords, each voice several detuned lines
CH=[(0,8.2,[38,50,57,64,65]),(7.6,14.6,[34,46,53,62,65]),(14,21.6,[41,53,60,64,69]),(21,29.4,[36,48,55,62,67]),(28.6,37.2,[34,46,53,60,65,69]),(36.6,45.4,[41,53,57,64,67]),(44.6,53.6,[43,55,58,65,69,74]),(54.2,61,[38,50,57,64]),(60.2,66,[34,46,53,62,65])]
for a,b,ns_ in CH:
    n=int((b-a+1.6)*SR);t=np.arange(n)/SR;E=np.clip(t/1.8,0,1)**1.5*np.clip((b-a+1.6-t)/1.8,0,1)**1.5
    for k,m in enumerate(ns_):
        f=m2f(m)
        for dt in(-.12,.0,.11):
            ph=rng.random()*6.28;fr=f*2**(dt/12)*(1+.0012*np.sin(2*np.pi*(.11+.05*k)*t+ph));p=2*np.pi*np.cumsum(fr)/SR+ph
            x=sum(np.sin(h*p)/h**1.9 for h in range(1,6))*(.75+.25*np.sin(2*np.pi*(.07+.03*k)*t+ph));put(bed,x*E,a-.4,.020/(1+.14*k),dt*5+(.5 if k%2 else -.5)*(k>1))
# --- soft keys: one note where the picture turns
def key(m,d=3.2,br=1):
    n=int(d*2*SR);t=np.arange(n)/SR;f=m2f(m);x=sum(np.sin(2*np.pi*f*h*np.sqrt(1+.0003*h*h)*t)*np.exp(-t*h**.8*1.1/d*2)/h**1.4*(br if h>2 else 1) for h in range(1,9));x+=bp(rng.standard_normal(n),200,1800)*np.exp(-t/.012)*.12;return x*np.clip(t/.004,0,1)
for t,m,g in[(.7,69,.8),(2.1,72,.7),(4,74,.6),(5.0,69,.5),(7.6,65,.7),(9.75,70,.9),(11.7,74,.8),(12.9,77,1),(12.95,65,.7),(15.9,81,.7),(17.4,72,.6),(18.6,76,.5),(21.2,74,.7),(26.5,67,.8),(27.8,62,.6),(29.6,70,.7),(31.6,72,.5),(33.7,77,.6),(35.1,81,.8),(39,72,.6),(41.2,76,.5),(42.0,79,.6),(55.4,69,.5),(57.3,65,.5),(59.1,62,.6),(62.7,70,.9),(62.75,77,.7),(64.7,74,.6)]:
    x=key(m);put(dry,x,t,.045*g,(m-70)/16);put(wet,x,t,.075*g,(m-70)/16)
# --- low hits
def hit(d=2.6,f0=70,f1=34):
    n=int(d*SR);t=np.arange(n)/SR;f=f1+(f0-f1)*np.exp(-t/.07);return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/(d*.3))*np.clip(t/.003,0,1)
for t,g in[(9.71,.28),(12.9,.30),(24.1,.62),(26.48,.34),(38.7,.36),(47.6,.5),(54.15,.5),(62.75,.42)]: h=np.tanh(hit()*3.2);h=h*.55+bp(h,110,700)*1.5;put(dry,h,t,g*.27);put(wet,h,t,g*.10)
# --- printer: numbers arriving, one tick a digit
def tick(f,d=.02): n=int(d*4*SR);t=np.arange(n)/SR;return (bp(rng.standard_normal(n),f*.6,f*1.7)*np.exp(-t/(d*.35))+.5*np.sin(2*np.pi*f*.31*t)*np.exp(-t/(d*.5)))
t=1.5
while t<9.6:
    for k in range(3): put(dry,tick(2300+rng.random()*900),t+k*.052,.055*(.6+.4*rng.random())*np.clip((t-1.3)/1.2,0,1),rng.uniform(-.5,.5))
    put(wet,tick(1800),t,.05,0);t+=.235 if rng.random()<.86 else .52
# --- pastel on paper
t=9.9
while t<12.7:
    d=rng.uniform(.16,.34);n=int(d*SR);u=np.arange(n)/n;x=bp(rng.standard_normal(n),900,5200)*np.sin(np.pi*u)**.7*(.55+.45*np.abs(bp(rng.standard_normal(n),None,60)*9).clip(0,1));put(dry,x,t,.055,.35);put(wet,x,t,.018,.35);t+=d+rng.uniform(.03,.10)
room=bp(rng.standard_normal(N),120,900)*ramp([(0,0),(.4,1),(12.7,1),(13.4,0),(66,0)]);put(dry,room,0,.006)
# --- moves of air, filtered so they rise or fall with the picture
def air(d,f0,f1,pk=.7):
    n=int(d*SR);u=np.arange(n)/n;out=np.zeros(n);x=rng.standard_normal(n);B=10;L=n//B
    for k in range(B+1):
        c=f0*(f1/f0)**(k/B);w=np.clip(1-abs(np.arange(n)/L-k),0,1);out+=bp(x,c*.6,c*1.6)*w
    return out*np.where(u<pk,(u/pk)**2.2,((1-u)/(1-pk)).clip(0)**1.6)
for t,d,a,b,pk,g in[(0,2.0,300,1500,.5,.05),(14.2,1.8,1800,160,.55,.10),(15.9,1.6,240,1500,.65,.06),(23.5,.75,300,2200,.9,.13),(35.2,1.4,400,1700,.45,.06),(37.4,1.8,200,1100,.72,.12),(44.8,3.0,180,1900,.9,.10),(52.0,2.2,300,4200,.96,.24),(64.4,1.7,200,1300,.7,.09)]:
    x=air(d,a,b,pk);put(dry,x,t,g,-.2);put(dry,air(d,a*1.1,b*.9,pk),t,g,.3);put(wet,x,t,g*.5)
# --- glass, as the words become a mirror
for k,f in enumerate([2093,2794,3520,4699]): 
    n=int(2.4*SR);tt=np.arange(n)/SR;x=np.sin(2*np.pi*f*tt)*np.exp(-tt/(.5-.08*k));put(wet,x,35.12+k*.03,.022,(-1)**k*.4)
# --- the road under the wheels
rd=bp(rng.standard_normal(N),35,170)*ramp([(0,0),(36.2,0),(39,1),(46,1.5),(47.7,1.6),(48.1,0),(66,0)]);put(dry,rd,0,.055,-.1);put(dry,bp(rng.standard_normal(N),400,1100)*ramp([(0,0),(37.5,0),(39.5,.6),(47,1.2),(47.7,0),(66,0)]),0,.010,.2)
# --- information: small tones thickening until they stop
SCL=[74,76,77,81,83,86,88,89,93]
t=47.65
while t<54.05:
    u=(t-47.65)/6.4;m=SCL[rng.integers(9)]+(12 if rng.random()<.3 else 0);n=int(.13*SR);tt=np.arange(n)/SR;x=np.sin(2*np.pi*m2f(m)*tt)*np.exp(-tt/.028)+.35*tick(3200)[:n].sum()*0;p=rng.uniform(-1,1);g=.020+.050*u**1.4;put(dry,x,t,g,p);put(wet,x,t,g*.8,p);t+=max(.012,.11*(1-u)**1.3+.012)*rng.uniform(.5,1.5)
# --- the probe: its signal, fainter as it goes; then what comes back
def beep(f=1174.7,d=.085): n=int((d+.02)*SR);tt=np.arange(n)/SR;return np.sin(2*np.pi*f*tt)*np.clip(tt/.004,0,1)*np.clip((d+.02-tt)/.012,0,1)
t=55.0
while t<59.9:
    u=(t-55)/4.9;g=.05*(1-u)**2+.0025
    for k in(0,.17): put(dry,beep(),t+k,g*(1-.6*u),.15+.35*u);put(wet,beep(),t+k,g*(.5+.8*u),.15+.35*u)
    t+=.98
for k,s in enumerate([60.92,61.62,62.32]):
    n=int(3*SR);tt=np.arange(n)/SR;x=(np.sin(2*np.pi*587.33*tt)+.4*np.sin(2*np.pi*1174.7*tt))*np.exp(-tt/.7)*np.clip(tt/.01,0,1);put(wet,x,s,.05+.02*k,.3);put(dry,x,s,.03+.015*k,.3)
# --- room for it all to ring in
n=int(4.2*SR);tt=np.arange(n)/SR;ir=np.stack([bp(rng.standard_normal(n),180,5200)*np.exp(-tt/.85)*np.clip(tt/.02,0,1) for _ in(0,1)],1);ir/=np.sqrt((ir**2).sum(0))
rev=np.stack([fftconvolve(wet[:,k]+bed[:,k]*.35,ir[:,k])[:N] for k in(0,1)],1)
duck=ramp([(0,.75),(1.5,1),(23.4,1),(24.05,.35),(24.6,.55),(26.4,.7),(27,1),(47,1),(53.6,1.25),(54.1,.05),(55.5,.22),(60.5,.45),(62.6,1.2),(65,1),(66,.75)])[:,None]
mix=dry+bed*duck*1.25+rev*.95
mix=np.stack([bp(mix[:,k],28,None,2) for k in(0,1)],1)
f=int(.03*SR);mix[:f]*=np.linspace(0,1,f)[:,None];g=int(.5*SR);mix[-g:]*=np.linspace(1,.0,g)[:,None]**.7
mix=np.tanh(mix/np.abs(mix).max()*1.5)/np.tanh(1.5)*.89
wavfile.write('snd.wav',SR,(mix*32767).astype(np.int16))
for a in range(0,66,6): print(a,round(20*np.log10(np.sqrt((mix[a*SR:(a+6)*SR]**2).mean())+1e-9),1),end='  ')

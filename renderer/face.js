// Visor glass: every glow, eye shape and reflection is drawn in one fragment shader,
// so no bloom pass is needed and the window can stay transparent.
import * as THREE from 'three';

export const EYES = { happy: 0, open: 1, closed: 2, sad: 3, angry: 4, heart: 5, star: 6, dizzy: 7, squeeze: 8, wide: 9, bars: 10, sleepy: 11, ask: 12, asleep: 13 };

const vert = `
attribute float rim;
varying vec3 vP; varying vec3 vV; varying vec3 vN; varying vec3 vNv; varying float vRim;
uniform vec3 uCam;
void main(){
  vP = position; vV = position - uCam; vN = normal; vRim = rim;
  vNv = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
}`;

const frag = `
precision highp float;
varying vec3 vP; varying vec3 vV; varying vec3 vN; varying vec3 vNv; varying float vRim;
uniform int uA, uB; uniform float uMix, uTime, uOpenL, uOpenR, uSize, uText, uEyes, uPower, uSheen;
uniform vec2 uLook; uniform vec3 uGlow; uniform vec4 uBeat; uniform sampler2D uTex, uAud; uniform float uViz, uKick; uniform int uVizMode; uniform vec3 uGlow2, uDeep, uHalo, uCore, uLine, uAlt; uniform float uTheme;
float spec(float x){ return texture2D(uAud,vec2(clamp(x,0.,1.),.25)).r; }
float wav(float x){ return texture2D(uAud,vec2(clamp(x,0.,1.),.75)).r; }

float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
float arcUp(vec2 p, float r, float hw, float t){           // cap of a circle, ends rounded
  float a=asin(clamp(hw/r,0.,1.)); float th=atan(p.x,p.y);
  if(abs(th)<a) return abs(length(p)-r)-t;
  vec2 e=vec2(sin(a),cos(a))*r; return length(vec2(abs(p.x),p.y)-e)-t;
}
float heart(vec2 p){ p*=.62; p.y+=.52; p.x=abs(p.x);
  if(p.y+p.x>1.) return (length(p-vec2(.25,.75))-.3535)/.62;
  return sqrt(min(dot(p-vec2(0.,1.),p-vec2(0.,1.)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y)/.62; }
float star(vec2 p, float r){ const vec2 k1=vec2(.809017,-.587785),k2=vec2(-.809017,-.587785);
  p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r;
  vec2 ba=.48*vec2(-k1.y,k1.x)-vec2(0.,1.); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);
  return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
float shape(int id, vec2 p, float s){
  if(id==0) return arcUp(p-vec2(0.,-.52), .77, .635, .25);
  if(id==1) return box(p, vec2(.50,.74), .48);
  if(id==2) return box(p, vec2(.70,.13), .13);
  if(id==3){ float d=box(p,vec2(.54,.66),.46); return max(d, dot(p-vec2(0.,.24),normalize(vec2(s*.5,1.)))); }
  if(id==4){ float d=box(p,vec2(.56,.62),.44); return max(d, dot(p-vec2(0.,.12),normalize(vec2(-s*.6,1.)))); }
  if(id==5) return heart(p*(1.-.10*sin(uTime*7.)))-.05;
  if(id==6){ float a=.25*sin(uTime*3.); mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a)); return star(r*p,.86)-.10; }
  if(id==7){ float r=length(p), a=atan(p.y,p.x)*s+uTime*6.; float k=.36; float d=abs(mod(r-a*k/6.2832+k*.5,k)-k*.5)-.075; return max(d,r-.80); }
  if(id==8){ vec2 q=vec2(p.x*s,p.y); return min(seg(q,vec2(.42,.44),vec2(-.42,0.)),seg(q,vec2(.42,-.44),vec2(-.42,0.)))-.17; }
  if(id==9) return length(p)-.80;
  if(id==10){ float d=9.; for(int i=0;i<3;i++){ float h=(i==0?uBeat.x:(i==1?uBeat.y:uBeat.z)); if(s>0.) h=(i==0?uBeat.y:(i==1?uBeat.w:uBeat.x));
      d=min(d, box(p-vec2(float(i-1)*.52,-.62+.12+h*.66),vec2(.17,.12+h*.66),.16)); } return d; }
  if(id==11){ return max(box(p,vec2(.54,.62),.46), p.y-.02); }
  if(id==12){ float d=1.; vec2 q=p-vec2(0.,.30); float r=.34; float a=atan(q.x,q.y); 
      d = (a>-1.7&&a<2.7)? abs(length(q)-r) : min(length(q-r*vec2(sin(-1.7),cos(-1.7))),length(q-r*vec2(sin(2.7),cos(2.7))));
      d=min(d,seg(p,vec2(.03,-.05),vec2(0.,-.26))); return min(d-.13,length(p-vec2(0.,-.68))-.17); }
  return arcUp(vec2(p.x,-p.y)-vec2(0.,-.62), .82, .60, .13);
}
float eye(vec2 p, float s, float open){
  p.y/=max(open,.09); 
  float d=mix(shape(uA,p,s),shape(uB,p,s),uMix);
  return d*mix(1.,max(open,.09),.75);
}
// returns signed distance to the drawing, h = 0..1 position in the colour ramp
float viz(vec2 p, out float h){
  h=0.;
  if(uVizMode==0){ float w=.40, i=clamp(floor(p.x/w+.5),-7.,7.), a=spec(abs(i)/7.6*.9+.02), H=.10+a*1.35*(1.-.045*abs(i)); h=abs(p.y)/1.4; return box(p-vec2(i*w,0.),vec2(.125,H),.12); }          // mirrored bars
  if(uVizMode==1){ float x=p.x/6.4+.5, e=smoothstep(3.2,1.6,abs(p.x)), y=wav(x)*1.35*e, y2=wav(x+.012)*1.35*e; h=abs(p.y)/1.2; return abs(p.y-y)/sqrt(1.+pow((y2-y)/.077,2.))-.075; }                    // oscilloscope
  if(uVizMode==2){ float r=length(p), a=abs(atan(p.x,p.y))/3.14159, k=floor(a*18.+.5)/18., R=.62+.16*uKick, L=.10+spec(k*.85+.03)*.85; vec2 d=vec2(sin(k*3.14159),cos(k*3.14159)); vec2 q=vec2(abs(p.x),p.y);   // sun
    h=(r-R)/.9; return min(seg(q,d*(R+.16),d*(R+.16+L))-.055, abs(r-R)-.06); }
  if(uVizMode==3){ float d=9.; for(int i=0;i<3;i++){ float f=float(i), y=-.95+f*.52, s=spec(abs(p.x)/3.4*.8+.05+f*.06), t=y+s*(1.1-.2*f)*smoothstep(3.3,1.2,abs(p.x))+.06*sin(p.x*3.+uTime*2.+f); d=min(d,abs(p.y-t)-.045); } h=(p.y+1.)/2.2; return d; }  // hills
  { vec2 c=vec2(.52), i=clamp(floor(p/c+.5),vec2(-6.,-2.),vec2(6.,2.)); float a=spec(abs(i.x)/6.8), on=smoothstep(.0,.2,a*5.4-(i.y+2.)); h=(i.y+2.)/4.; return length(p-i*c)-mix(.05,.19,on); }                    // dot matrix
}
void main(){
  vec3 rd=normalize(vV);
  // the eye panel sits behind the glass, which gives real parallax
  float t=(2.45-vP.z)/min(rd.z,-.12); vec2 q=(vP+rd*max(t,0.)).xy;
  vec2 g=vP.xy;
  vec3 N=normalize(vN); float fres=pow(1.-clamp(dot(N,-rd),0.,1.),2.2);
  float up=smoothstep(-2.6,2.0,g.y);
  vec3 col=mix(uDeep*.80,uDeep*.56,up);
  col=mix(col,uDeep,smoothstep(1.6,3.9,abs(g.x))*.75);
  vec2 c=vec2(0.,-.55)+uLook;
  float dl=eye((q-c-vec2(-1.80,0.))/uSize,-1.,uOpenL)*uSize, dr=eye((q-c-vec2(1.80,0.))/uSize,1.,uOpenR)*uSize;
  float d=min(dl,dr);
  float aa=fwidth(d)*.8+.012;
  float o=max(d,0.);
  float core=smoothstep(aa,-aa,d)*uEyes;
  float halo=(exp(-max(dl,0.)*3.6)+exp(-max(dr,0.)*3.6))*uEyes, wide=(exp(-max(dl,0.)*1.25)+exp(-max(dr,0.)*1.25))*uEyes;
  float p=uPower; float vc=0.;
  if(uViz>.01){ float h; vec2 vp=q-vec2(uLook.x*.35,-.42); float v=viz(vp,h); vec3 gc=mix(uGlow,uGlow2,clamp(h,0.,1.)); float en=smoothstep(3.75,3.0,abs(vp.x)); vc=smoothstep(.03,-.03,v)*uViz*en; col+=(gc*exp(-max(v,0.)*5.)*.85+gc*exp(-max(v,0.)*1.5)*.22*(.5+uKick))*uViz*en*p; col=mix(col,mix(vec3(.82,1.,1.),gc+.35,.45*clamp(h,0.,1.)),vc); }
  col+=uGlow*halo*.80*p + uHalo*wide*.26*p;
  vec4 tx=texture2D(uTex, vec2(q.x/6.6+.5,(q.y+.40)/3.3+.5));
  col+=(uGlow*tx.g*1.15)*uText*p;
  col=mix(col,uCore,clamp(core+tx.r*uText,0.,1.)*min(p,1.));
  // painted studio reflections, they slide a little when the head turns
  vec2 sh=vec2(vNv.x-N.x,vNv.y-N.y)*-1.4;
  vec2 b=g-sh-vec2(.95,.90); b=mat2(.94,-.34,.34,.94)*b;
  float bl=box(b+vec2(.18*b.y,0.),vec2(1.42,.76),.70);
  col=mix(col,mix(vec3(.50,.68,.98),uAlt*.5+.42,uTheme),smoothstep(.03,-.03,bl)*(.27+.12*smoothstep(-.8,.8,b.y))*uSheen);
  float band=smoothstep(-.03,.03,g.y-sh.y-(.98+.10*sin(g.x*1.1)))*smoothstep(3.6,2.2,abs(g.x));
  col=mix(col,mix(vec3(.24,.40,.90),uAlt*.6+.2,uTheme),band*.13*uSheen);
  float low=smoothstep(.04,-.04,g.y+2.02+.10*sin(g.x*1.3+1.)-g.x*g.x*.055);
  col=mix(col,mix(vec3(.12,.36,.92),uAlt*.7+.08,uTheme),low*.12*uSheen);
  col+=mix(vec3(.05,.24,.62),uAlt*.55,uTheme)*fres*.22;
  // cyan light line around the glass
  col=mix(col,uDeep*.7,smoothstep(.16,.09,vRim)*.55);
  col=mix(col,uLine*mix(.35,1.,min(p,1.)),smoothstep(.085,.045,vRim));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

export function makeFace(geometry) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384;
  const tex = new THREE.CanvasTexture(canvas); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const u = {
    uCam: { value: new THREE.Vector3(0, 0, 50) }, uA: { value: 1 }, uB: { value: 1 }, uMix: { value: 1 }, uTime: { value: 0 },
    uOpenL: { value: 1 }, uOpenR: { value: 1 }, uSize: { value: 1 }, uText: { value: 0 }, uEyes: { value: 1 }, uPower: { value: 1 }, uSheen: { value: 1 },
    uLook: { value: new THREE.Vector2() }, uGlow: { value: new THREE.Color(0.0, 0.72, 1.0) }, uBeat: { value: new THREE.Vector4(.3, .3, .3, .3) }, uTex: { value: tex }, uAud: { value: null }, uViz: { value: 0 }, uVizMode: { value: 0 }, uKick: { value: 0 }, uGlow2: { value: new THREE.Color(.75, .12, 1) },
    uDeep: { value: new THREE.Color(.002, .042, .72) }, uHalo: { value: new THREE.Color(0, .245, 1) }, uCore: { value: new THREE.Color(.8, 1, 1) }, uLine: { value: new THREE.Color(0, .86, 1) }, uAlt: { value: new THREE.Color(0, .5, 1) }, uTheme: { value: 0 },
  };
  const audio = new Float32Array(64 * 2 * 4), aud = new THREE.DataTexture(audio, 64, 2, THREE.RGBAFormat, THREE.FloatType); aud.minFilter = aud.magFilter = THREE.LinearFilter; aud.needsUpdate = true; u.uAud.value = aud;
  const setAudio = (spec, wave) => { for (let i = 0; i < 64; i++) { const k = i / 63 * (spec.length - 1), j = Math.floor(k), a = spec[j] + ((spec[j + 1] ?? spec[j]) - spec[j]) * (k - j); audio[i * 4] += (a - audio[i * 4]) * (a > audio[i * 4] ? .6 : .22); if (wave) audio[(64 + i) * 4] = wave[i]; } aud.needsUpdate = true; };
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u });
  const mesh = new THREE.Mesh(geometry, mat);
  const inv = new THREE.Matrix4();
  mesh.onBeforeRender = (r, s, cam) => { u.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv.copy(mesh.matrixWorld).invert()); };

  // Text / icon layer. Red channel = bright core, green channel = glow.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tmp = document.createElement('canvas'); tmp.width = 768; tmp.height = 384; const tc = tmp.getContext('2d', { willReadFrequently: true });
  let last = '';
  function draw(key, paint) {
    if (key === last) return; last = key;
    const W = 768, H = 384;
    tc.clearRect(0, 0, W, H); tc.save(); tc.fillStyle = tc.strokeStyle = '#fff'; tc.lineCap = tc.lineJoin = 'round'; paint(tc, W, H); tc.restore();
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.filter = 'blur(26px)'; ctx.drawImage(tmp, 0, 0); ctx.filter = 'blur(9px)'; ctx.globalAlpha = .8; ctx.drawImage(tmp, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#0f0'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const m = tc.getImageData(0, 0, W, H), dst = ctx.getImageData(0, 0, W, H);
    for (let i = 0; i < m.data.length; i += 4) dst.data[i] = m.data[i + 3];
    ctx.putImageData(dst, 0, 0); tex.needsUpdate = true;
  }
  return { mesh, u, draw, setAudio };
}

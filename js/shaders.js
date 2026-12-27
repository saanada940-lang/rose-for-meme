"use strict";

/* Shape of the rose: petals, sepals, leaves and stem */
const SURF = `
uniform int uType;      // 0 petal, 1 sepal, 2 leaf, 3 stem
uniform vec4 uP;        // petal: azimuth,k,seed,bloom | leaf: azimuth,t,length,seed
uniform float uTime;
vec3 stemAt(float t){ return vec3(.22*sin(t*3.0)*t, -4.1*t, .12*sin(t*4.4)*t); }
vec3 spine(float a, float b, float v, float L){
  float bb = abs(b) < .001 ? .001 : b;
  return vec3(L*(cos(a)-cos(a+bb*v))/bb, L*(sin(a+bb*v)-sin(a))/bb, 0.);
}
vec3 surf(float u, float v){
  if(uType == 0){
    float az=uP.x, k=uP.y, sd=uP.z, bl=uP.w;
    float au = abs(u);
    float v2 = v*(1.0 - .2*au*au*au - .05*exp(-u*u*30.0));
    float L = mix(.95, 1.55, k);
    float a = mix(mix(.75,1.28,k), mix(.62,1.68,k), bl);
    float b = mix(mix(-1.5,-1.78,k), mix(-1.05,-.62,k), bl);
    vec3 s = spine(a, b, v2, L);
    float roll = bl*k*k*.24*pow(v2,5.0);
    float w = mix(.14, 1.0, smoothstep(0.0,.72,v));
    float psi = mix(mix(1.7,1.2,k), mix(1.55,.86,k), bl);
    float ang = az + u*psi*w;
    float r = .05 + k*.07 + s.x + roll + au*au*v*v*.1*k*bl;
    r *= 1.0 + .045*sin(u*7.0+sd*20.0)*v*v*bl;
    float y = s.y - roll*.95 - k*.13
            + .06*sin(u*5.0+sd*9.0 + sin(uTime*.7+sd*6.0)*.5)*v*v*v
            + au*au*v*.09*L*(1.0-k*.5);
    return vec3(r*cos(ang), y, r*sin(ang));
  }
  if(uType == 1){
    float az=uP.x, bl=uP.w;
    float a = mix(1.36, 2.15, bl), b = mix(-1.55, .3, bl);
    vec3 s = spine(a, b, v, mix(.95,1.0,bl));
    float ang = az + u*.34*pow(max(1.0-v,0.0),.6)*mix(1.6,1.0,bl);
    float r = .09 + s.x + .1*(1.0-bl)*v;
    return vec3(r*cos(ang), s.y - .14, r*sin(ang));
  }
  if(uType == 2){
    float az=uP.x, t=uP.y, len=uP.z;
    vec3 d = vec3(cos(az),0.,sin(az)), side = vec3(-sin(az),0.,cos(az));
    float sh = sin(3.14159*pow(clamp(v,0.,1.),.75));
    float serr = 1.0 + .06*sin(v*55.0);
    return stemAt(t) + d*(.06+v*len)
         + side*(u*len*.3*pow(max(sh,0.),.9)*serr)
         + vec3(0., len*(.55*v - .42*v*v) + abs(u)*.13*sh + .025*sin(uTime*.9+az*3.0)*v, 0.);
  }
  float ang = u*3.14159;
  float rad = .062 + .13*exp(-v*34.0) - .015*v;
  return stemAt(v) + vec3(cos(ang)*rad, -.1, sin(ang)*rad);
}`;

/* Sentences wrapped on the surfaces of the flower */
const VS_WORD = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 q;
layout(location=1) in vec4 iUV;     // u0, v0, du, dv
layout(location=2) in vec4 iRect;
layout(location=3) in vec4 iStart;  // xyz scatter, delay
layout(location=4) in vec3 iMisc;   // along, tint, rim
uniform mat4 uVP;
uniform vec3 uRight, uUp;
uniform float uGather;
${SURF}
out vec2 vT; out vec2 vT2; out float vE, vV, vTint, vRim, vDepth, vShow;
void main(){
  float along = iMisc.x;
  float u = iUV.x + (along < .5 ? (q.x-.5)*iUV.z : q.y*iUV.z);
  float v = iUV.y + (along < .5 ?  q.y*iUV.w    : (q.x-.5)*iUV.w);
  u = clamp(u,-1.0,1.0); v = clamp(v,0.0,1.0);
  vec3 target = surf(u, v);
  float g = clamp((uGather - iStart.w)/3.2, 0.0, 1.0);
  float e = g*g*g*(g*(g*6.0-15.0)+10.0);
  vec3 c = iStart.xyz;
  c.x += sin(uTime*.35 + iStart.y*2.0)*.7 + uTime*.12*sign(iStart.y);
  float asp = iRect.z/iRect.w;
  float h = .07 + .05*fract(iStart.w*7.31);
  float stretch = 1.0 + .8*sin(g*3.14159);
  float few = step(fract(iStart.x*13.7 + iStart.z*5.3), .055);
  vShow = max(smoothstep(.3,.85,g), few*.8);
  h *= mix(1.0, 1.5, few);
  vec3 fly = c + uRight*((q.x-.5)*h*asp*stretch) + uUp*(q.y*h);
  float sw = (1.0-e)*e*2.2;
  vec3 mid = vec3(sin(iStart.y*3.0+g*3.0), 0., cos(iStart.x*3.0+g*3.0))*sw*.6;
  vec3 p = mix(fly, target, e) + mid;
  gl_Position = uVP*vec4(p,1.0);
  vT  = iRect.xy + vec2(q.x, .5-q.y)*iRect.zw;
  vT2 = iRect.xy + vec2(1.0-q.x, .5-q.y)*iRect.zw;
  vE = e; vV = v; vTint = iMisc.y; vRim = iMisc.z; vDepth = gl_Position.w;
}`;
const FS_WORD = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uTex;
uniform int uType;
uniform float uGlow, uFade, uDim;
in vec2 vT; in vec2 vT2; in float vE, vV, vTint, vRim, vDepth, vShow;
out vec4 o;
void main(){
  float a = texture(uTex, gl_FrontFacing ? vT : vT2, -.35).a;
  if(a < .02) discard;
  vec3 col;
  if(uType == 0){
    col = mix(vec3(.80,.19,.42), vec3(1.0,.56,.74), smoothstep(.15,1.0,vV)*.8 + vTint*.35);
    col = mix(col, vec3(1.0,.82,.9), vRim);
    col = mix(col, vec3(1.0,.40,.90), uGlow*.8);
  } else {
    col = mix(vec3(.17,.43,.33), vec3(.55,.82,.71), vTint*.7 + vRim*.6);
    col = mix(col, vec3(.40,1.0,.72), uGlow*.85);
  }
  float big = step(.6, vRim)*step(vRim, .65);
  float alpha = a * mix(.30, (uType==0 ? .80 : .82) + vRim*.3 + big*.3, vE) * uFade * uDim * mix(vShow, 1.0, vE);
  alpha *= smoothstep(.08, .7, vDepth);
  o = vec4(col*alpha, alpha*(.86 - .35*uGlow));
}`;
/* Soft underlay that separates the petal layers */
const VS_FILL = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 g;
uniform mat4 uVP;
${SURF}
out vec2 vG; out vec3 vP;
void main(){
  vec3 p = surf(g.x, g.y);
  vG = g; vP = p;
  gl_Position = uVP*vec4(p,1.0);
}`;
const FS_FILL = `#version 300 es
precision highp float; precision highp int;
uniform int uType;
uniform float uAlpha;
uniform vec3 uEye;
in vec2 vG; in vec3 vP;
out vec4 o;
void main(){
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)) + 1e-6);
  float fres = 1.0 - abs(dot(n, normalize(uEye - vP)));
  float u = vG.x, v = vG.y;
  float edge = uType==3 ? 0.0 : max(smoothstep(.86,1.0,abs(u)), smoothstep(.91,1.0,v));
  float vein = pow(abs(sin(u*23.0 + sin(v*5.0)*1.5)), 14.0)*v*(1.0-v*.4);
  vec3 col; float a;
  if(uType == 0){
    col = mix(vec3(.12,.008,.055), vec3(.46,.085,.22), smoothstep(.0,.95,v));
    col += vec3(.20,.08,.12)*fres + vein*vec3(.16,.06,.10);
    col = mix(col, vec3(.95,.52,.70), edge*.7);
    a = .60 + edge*.15;
  } else {
    col = vec3(.025,.13,.10) + vec3(.05,.14,.11)*fres + vein*vec3(.08,.2,.14);
    col = mix(col, vec3(.45,.75,.62), edge*.7);
    a = .66;
  }
  a *= uAlpha*smoothstep(.06,.8,length(uEye - vP));
  o = vec4(col*a, a);
}`;
/* Readable sentences that float and face the camera */
const VS_BILL = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 q;
layout(location=1) in vec4 iFrom;   // xyz, delay
layout(location=2) in vec4 iRect;
layout(location=3) in vec4 iTo;     // xyz, height
layout(location=4) in vec2 iMisc;   // roll, phase
uniform mat4 uVP;
uniform vec3 uRight, uUp;
uniform float uTime, uM, uAlpha;
uniform int uMode;
out vec2 vT; out float vA; out float vD;
void main(){
  vec3 c; float h = iTo.w, a = uAlpha, roll = iMisc.x;
  if(uMode == 0){               // language wall: lifts off the petals, then returns
    float g = clamp(uM*1.5 - iFrom.w*.5, 0.0, 1.0);
    float e = g*g*(3.0-2.0*g);
    c = mix(iFrom.xyz, iTo.xyz, e);
    h *= mix(.3, 1.0, e); roll *= e;
    a *= smoothstep(0.0,.5,g);
  } else {                      // sentences orbiting the rose
    float ang = iTo.x + uTime*(.06 + .05*fract(iMisc.y*3.7));
    c = vec3(cos(ang)*iTo.y, iTo.z + sin(uTime*.5+iMisc.y*6.0)*.12, sin(ang)*iTo.y);
    a *= .30 + .70*pow(.5+.5*sin(uTime*1.1 + iMisc.y*6.283), 2.0);
  }
  float asp = iRect.z/iRect.w;
  vec2 d = vec2((q.x-.5)*h*asp, q.y*h);
  d = mat2(cos(roll), sin(roll), -sin(roll), cos(roll))*d;
  gl_Position = uVP*vec4(c + uRight*d.x + uUp*d.y, 1.0);
  vT = iRect.xy + vec2(q.x, .5-q.y)*iRect.zw;
  vA = a; vD = gl_Position.w;
}`;
const FS_BILL = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uTex; uniform vec3 uCol;
in vec2 vT; in float vA; in float vD;
out vec4 o;
void main(){
  float a = texture(uTex, vT, -.4).a * vA * smoothstep(.25, .9, vD);
  if(a < .01) discard;
  o = vec4(uCol*a, a*.85);
}`;
/* Glow (blur) and final composite */
const VS_POST = `#version 300 es
out vec2 v;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); v = p; gl_Position = vec4(p*2.0-1.0,0,1); }`;
const FS_BLUR = `#version 300 es
precision mediump float;
uniform sampler2D uTex; uniform vec2 uDir; in vec2 v; out vec4 o;
void main(){
  vec3 s = texture(uTex,v).rgb*.227;
  s += (texture(uTex,v+uDir*1.385).rgb + texture(uTex,v-uDir*1.385).rgb)*.316;
  s += (texture(uTex,v+uDir*3.23).rgb + texture(uTex,v-uDir*3.23).rgb)*.070;
  o = vec4(s,1);
}`;
const FS_COMP = `#version 300 es
precision mediump float;
uniform sampler2D uTex, uBlur; uniform float uK, uFade; in vec2 v; out vec4 o;
void main(){
  vec3 c = texture(uTex,v).rgb + texture(uBlur,v).rgb*uK;
  c = mix(c, 1.0-exp(-c*1.5), smoothstep(.55,1.2,max(c.r,max(c.g,c.b))));
  float vg = 1.0 - .35*pow(length(v-.5)*1.25, 3.0);
  o = vec4(c*vg*uFade + vec3(.012,.002,.010), 1);
}`;

// Shader card: a soft luminous flame rising behind a card's content.
// Plain WebGL1 fragment shader, no libraries. Colour follows the Settings background colour.
// Falls back to a CSS glow (.shc-fallback) when WebGL is missing; draws one still frame when motion is reduced.

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAG = `precision mediump float;
uniform vec2 res;uniform float time;uniform vec3 col;uniform float light;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/res;           // 0 at the bottom
  float asp=res.x/res.y;
  vec2 q=vec2(uv.x*asp,uv.y);
  float t=time*.6;
  // domain warp so the flame curls as it rises; noise scrolls upward so the motion reads as rising
  vec2 w=vec2(fbm(q*1.6+vec2(0.,-t*1.2)),fbm(q*1.6+vec2(5.2,-t*1.5)));
  float f=fbm(q*2.4+w*1.8+vec2(t*.15,-t*2.2));
  // flame height wobbles across the card and breathes over time; strongest near the bottom
  float top=.40+.20*fbm(vec2(q.x*1.4+t*.5,t*.8))+.06*sin(t*1.7+q.x*3.);
  float body=smoothstep(top+.18,top-.25,uv.y-(f-.5)*.55);
  // licking tongues that break off and rise above the main body
  float tongue=smoothstep(.62,.85,fbm(q*vec2(3.,1.6)+vec2(0.,-t*2.8)))*smoothstep(top+.35,top-.05,uv.y);
  float edge=smoothstep(0.,.08,uv.x)*smoothstep(1.,.92,uv.x);
  float a=clamp(max(body*(.55+f*.9),tongue*.7),0.,1.)*mix(.75,1.,edge);
  // colour ramp: deep shade of the theme colour -> theme colour -> pale core
  vec3 deep=col*.35;vec3 pale=mix(col,vec3(1.),.55);
  vec3 c=mix(deep,col,smoothstep(.1,.55,a));c=mix(c,pale,smoothstep(.62,1.,a*(.7+f*.5)));
  a*=light;
  gl_FragColor=vec4(c*a,a);
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/**
 * Mount a flame behind `card`. Returns a cleanup function.
 * opts: { color: "#A855F7", calm: false, light: false }
 */
export function mountShaderCard(card, opts = {}) {
  const host = document.createElement("span");
  host.className = "shc-bg";
  host.setAttribute("aria-hidden", "true");
  card.prepend(host);
  card.classList.add("shc");
  card.style.setProperty("--shc", opts.color || "#A855F7");

  const cv = document.createElement("canvas");
  const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) { host.classList.add("shc-fallback"); return () => { host.remove(); card.classList.remove("shc"); }; }
  host.appendChild(cv);

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); host.classList.add("shc-fallback"); return () => { host.remove(); card.classList.remove("shc"); }; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (k) => gl.getUniformLocation(pr, k);
  const uRes = U("res"), uTime = U("time"), uCol = U("col"), uLight = U("light");

  let color = opts.color || "#A855F7", calm = !!opts.calm, light = !!opts.light;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0, visible = true, t0 = performance.now(), frozenAt = 4.2;

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5); // the flame is soft, so a lower resolution looks the same and costs less
    const w = Math.max(1, Math.round(host.clientWidth * dpr)), hgt = Math.max(1, Math.round(host.clientHeight * dpr));
    if (cv.width !== w || cv.height !== hgt) { cv.width = w; cv.height = hgt; }
    gl.viewport(0, 0, w, hgt);
  };
  const draw = (sec) => {
    size();
    gl.uniform2f(uRes, cv.width, cv.height);
    gl.uniform1f(uTime, sec);
    gl.uniform3fv(uCol, rgb(color));
    gl.uniform1f(uLight, light ? 0.85 : 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const still = () => calm; // site "Reduce motion" freezes it; the OS setting only slows it (see loop)
  const loop = () => { raf = 0; if (!visible) return; const sec = (performance.now() - t0) / 1000; draw(reduce.matches ? frozenAt + sec * 0.25 : sec); if (!still()) raf = requestAnimationFrame(loop); };
  const kick = () => { if (still()) { cancelAnimationFrame(raf); raf = 0; draw(frozenAt); } else if (!raf && visible) raf = requestAnimationFrame(loop); };

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); });
  io.observe(card);
  const ro = new ResizeObserver(() => { if (still()) draw(frozenAt); });
  ro.observe(host);
  const onVis = () => { visible = !document.hidden; kick(); };
  document.addEventListener("visibilitychange", onVis);
  reduce.addEventListener?.("change", kick);
  kick();

  const stop = () => {
    cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    reduce.removeEventListener?.("change", kick);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    host.remove(); card.classList.remove("shc");
  };
  stop.set = (o) => {
    if (o.color) { color = o.color; card.style.setProperty("--shc", color); }
    if ("calm" in o) calm = !!o.calm;
    if ("light" in o) light = !!o.light;
    kick();
  };
  return stop;
}

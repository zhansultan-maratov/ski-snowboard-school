// ============================================================================
// REAL-TIME LIQUID CHROME SHADER ENGINE (WebGL + 2D Fallback)
// Seamless edge-pinned molten mercury advection & prismatic chrome reflections
// ============================================================================

(function () {
  const VERT_SRC = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_tex;
    uniform float u_time;
    uniform vec2 u_res;
    uniform vec2 u_mouse;
    uniform float u_mode; // 0.2 = heroLeft, 0.5 = heroRight, 1.0 = sectionT, 2.0 = sectionDrip

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = rot * p * 2.04 + vec2(1.7, 9.2);
        a *= 0.5;
      }
      return v;
    }

    vec3 chromeEnv(float envVal, float irid) {
      float bands = 0.5 + 0.5 * cos(envVal * 8.2 + sin(envVal * 3.6) * 1.1);
      bands = pow(bands, 1.25);

      vec3 darkMetal = vec3(0.11, 0.13, 0.16);
      vec3 midSilver = vec3(0.68, 0.73, 0.78);
      vec3 pureSpec  = vec3(1.00, 1.00, 1.00);

      vec3 metal = mix(darkMetal, midSilver, smoothstep(0.08, 0.55, bands));
      metal = mix(metal, pureSpec, smoothstep(0.52, 0.92, bands));

      float edgePrism = smoothstep(0.32, 0.50, bands) * (1.0 - smoothstep(0.50, 0.72, bands));
      vec3 warmPrism = vec3(1.0, 0.36, 0.14);
      vec3 coolPrism = vec3(0.10, 0.76, 1.00);
      vec3 prismCol = mix(coolPrism, warmPrism, 0.5 + 0.5 * sin(irid * 6.2831));

      metal += prismCol * edgePrism * 0.70;
      return clamp(metal, 0.0, 1.0);
    }

    void main() {
      vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);

      // Valid GLSL ES 1.00 smoothstep (edge0 < edge1 ALWAYS!) so screen borders stay 100% flush!
      float pinL = smoothstep(0.0, 0.045, v_uv.x);
      float pinR = 1.0 - smoothstep(0.955, 1.0, v_uv.x);
      float pinT = smoothstep(0.0, 0.08, v_uv.y);

      float edgePin = pinT;
      if (u_mode < 0.35) {
        // Hero Left: flush with left & top
        edgePin = pinL * pinT;
      } else if (u_mode < 0.75) {
        // Hero Right: flush with right & top
        edgePin = pinR * pinT;
      } else if (u_mode < 1.5) {
        // Section 01 T-sculpture: flush with left, right & top
        edgePin = pinL * pinR * pinT;
      } else {
        // Section 02 Drip: flush with left, right & top (#E8FF47 seam!)
        edgePin = pinL * pinR * smoothstep(0.0, 0.28, v_uv.y);
      }

      vec2 flowDir = vec2(0.16, -0.78);
      vec2 uvScaled = v_uv * vec2(3.2, 6.0);
      if (u_mode > 0.8 && u_mode < 1.5) {
        // Constant velocity vector prevents time-accumulated shear banding at the T-neck!
        flowDir = vec2(-0.26, -0.68);
        uvScaled = v_uv * vec2(6.2, 4.8);
      } else if (u_mode > 1.5) {
        flowDir = vec2(-0.65, -0.45);
        uvScaled = v_uv * vec2(10.0, 2.2);
      }

      float t = u_time * 0.55;
      float n1 = fbm(uvScaled + flowDir * t);
      float n2 = fbm(uvScaled * 1.55 - flowDir.yx * (t * 0.72) + vec2(n1 * 1.5));
      float liquidWave = fbm(uvScaled * 1.12 + vec2(n1, n2) * 1.65 + flowDir * (t * 1.1));

      // Smooth Gaussian cursor sheen (NO high-frequency sine rings!)
      vec2 dMouse = (v_uv - u_mouse) * aspect;
      float mDist2 = dot(dMouse, dMouse);
      float mGlow = exp(-mDist2 * 10.0);

      vec2 silhouetteWarp = vec2(
        (n1 - 0.5) * 0.0055,
        (n2 - 0.5) * 0.0085
      ) * edgePin;

      vec2 sampleUV = clamp(v_uv + silhouetteWarp, 0.001, 0.999);
      vec4 baseTex = texture2D(u_tex, sampleUV);

      if (baseTex.a < 0.015) {
        discard;
      }

      // On Section 02 Drip (u_mode > 1.5), keep pure #E8FF47 lime pixels above the chrome wave 100% exact!
      if (u_mode > 1.5) {
        float distLime = abs(baseTex.r - 0.9098) + abs(baseTex.g - 1.0) + abs(baseTex.b - 0.2784);
        if (distLime < 0.14) {
          gl_FragColor = vec4(0.9098, 1.0, 0.2784, 1.0);
          return;
        }
      }

      vec2 texel = 1.0 / max(u_res, vec2(1.0));
      float aL = texture2D(u_tex, clamp(sampleUV - vec2(texel.x * 3.5, 0.0), 0.0, 1.0)).a;
      float aR = texture2D(u_tex, clamp(sampleUV + vec2(texel.x * 3.5, 0.0), 0.0, 1.0)).a;
      float aU = texture2D(u_tex, clamp(sampleUV - vec2(0.0, texel.y * 3.5), 0.0, 1.0)).a;
      float aD = texture2D(u_tex, clamp(sampleUV + vec2(0.0, texel.y * 3.5), 0.0, 1.0)).a;
      float interior = smoothstep(0.35, 0.98, min(min(aL, aR), min(aU, aD)));

      vec2 flowDisp = (vec2(n2 - 0.5, liquidWave - 0.5) * 0.038 + vec2(0.0, -sin(u_time * 1.2 + v_uv.x * 6.0) * 0.012)) * interior;
      float dispAmt = 0.0055 * interior;

      vec3 colR = texture2D(u_tex, clamp(sampleUV + flowDisp + vec2(dispAmt, -dispAmt * 0.5), 0.001, 0.999)).rgb;
      vec3 colG = texture2D(u_tex, clamp(sampleUV + flowDisp, 0.001, 0.999)).rgb;
      vec3 colB = texture2D(u_tex, clamp(sampleUV - flowDisp - vec2(dispAmt, -dispAmt * 0.5), 0.001, 0.999)).rgb;
      vec3 advectedBase = vec3(colR.r, colG.g, colB.b);

      float baseLum = dot(advectedBase, vec3(0.299, 0.587, 0.114));
      float envCoord = baseLum * 0.68 + liquidWave * 0.50 + mGlow * 0.35 + u_time * 0.15;
      vec3 proceduralMercury = chromeEnv(envCoord, n1 + u_time * 0.12 + v_uv.y);

      float flowMix = 0.44 * interior + 0.12;
      vec3 finalRGB = mix(advectedBase, proceduralMercury, flowMix);

      float streamPhase = (v_uv.y * 2.4 - u_time * 0.45) + liquidWave * 1.6 + v_uv.x * 1.1;
      float specStream = pow(0.5 + 0.5 * sin(streamPhase * 6.28318), 8.0) * interior;
      finalRGB += vec3(0.94, 0.98, 1.0) * (specStream * 0.38 + mGlow * 0.18 * interior);

      gl_FragColor = vec4(clamp(finalRGB, 0.0, 1.0), baseTex.a);
    }
  `;

  const instances = [];

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createChromeInstance(canvas) {
    const key = canvas.getAttribute("data-chrome");
    const modeAttr = parseFloat(canvas.getAttribute("data-chrome-mode") || "0");
    const dataUrl = window.CHROME_TEXTURES && window.CHROME_TEXTURES[key];
    if (!dataUrl) return;

    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: true });
    const img = new Image();

    if (!gl) {
      img.onload = () => {
        const ctx = canvas.getContext("2d");
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
      };
      img.src = dataUrl;
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    const inst = {
      canvas,
      gl,
      prog,
      buf,
      aPos: gl.getAttribLocation(prog, "a_pos"),
      uTex: gl.getUniformLocation(prog, "u_tex"),
      uTime: gl.getUniformLocation(prog, "u_time"),
      uRes: gl.getUniformLocation(prog, "u_res"),
      uMouse: gl.getUniformLocation(prog, "u_mouse"),
      uMode: gl.getUniformLocation(prog, "u_mode"),
      mode: modeAttr,
      tex: gl.createTexture(),
      ready: false,
      visible: true,
      mouse: [-1.0, -1.0],
      targetMouse: [-1.0, -1.0]
    };

    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      gl.viewport(0, 0, img.width, img.height);
      gl.bindTexture(gl.TEXTURE_2D, inst.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      inst.ready = true;
    };
    img.src = dataUrl;

    instances.push(inst);
  }

  window.addEventListener("pointermove", (e) => {
    const cx = e.clientX;
    const cy = e.clientY;
    for (let i = 0; i < instances.length; i++) {
      const inst = instances[i];
      if (!inst.visible || !inst.ready) continue;
      const rect = inst.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        inst.targetMouse[0] = (cx - rect.left) / rect.width;
        inst.targetMouse[1] = (cy - rect.top) / rect.height;
      }
    }
    const btn = e.target && e.target.closest ? e.target.closest(".btn-chrome") : null;
    if (btn) {
      const r = btn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        btn.style.setProperty("--mx", (((cx - r.left) / r.width) * 100).toFixed(1) + "%");
        btn.style.setProperty("--my", (((cy - r.top) / r.height) * 100).toFixed(1) + "%");
      }
    }
  }, { passive: true });

  function setupVisibilityObserver() {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const found = instances.find((it) => it.canvas === entry.target);
        if (found) found.visible = entry.isIntersecting;
      });
    }, { rootMargin: "250px" });
    instances.forEach((inst) => io.observe(inst.canvas));
  }

  const t0 = performance.now();
  function renderLoop(now) {
    const elapsed = (now - t0) * 0.001;
    for (let i = 0; i < instances.length; i++) {
      const inst = instances[i];
      if (!inst.ready || !inst.visible) continue;
      const screen = inst.canvas.closest(".screen");
      if (screen && !screen.classList.contains("active")) continue;

      inst.mouse[0] += (inst.targetMouse[0] - inst.mouse[0]) * 0.08;
      inst.mouse[1] += (inst.targetMouse[1] - inst.mouse[1]) * 0.08;

      const gl = inst.gl;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(inst.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
      gl.enableVertexAttribArray(inst.aPos);
      gl.vertexAttribPointer(inst.aPos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, inst.tex);
      gl.uniform1i(inst.uTex, 0);
      gl.uniform1f(inst.uTime, elapsed);
      gl.uniform2f(inst.uRes, inst.canvas.width, inst.canvas.height);
      gl.uniform2f(inst.uMouse, inst.mouse[0], inst.mouse[1]);
      gl.uniform1f(inst.uMode, inst.mode);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    requestAnimationFrame(renderLoop);
  }

  window.initLiquidChrome = function () {
    document.querySelectorAll(".liquid-chrome-canvas").forEach((c) => {
      if (!c.dataset.initialized) {
        c.dataset.initialized = "1";
        createChromeInstance(c);
      }
    });
    setupVisibilityObserver();
  };

  requestAnimationFrame(renderLoop);
})();

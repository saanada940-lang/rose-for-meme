"use strict";

/** Draws one frame of the film at any time t. */
class RoseRenderer {
  constructor(canvas, sentences) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("المتصفح ده مش بيدعم WebGL2. جرّبي Chrome أو Safari حديث.");
    this.gl = gl;
    this.canvas = canvas;
    this.quality = Math.min(window.devicePixelRatio || 1, 2);
    this.targets = [];
    this.wall = null;
    this.wallAspect = 0;

    this.programs = {
      word: createProgram(gl, VS_WORD, FS_WORD),
      fill: createProgram(gl, VS_FILL, FS_FILL),
      billboard: createProgram(gl, VS_BILL, FS_BILL),
      blur: createProgram(gl, VS_POST, FS_BLUR),
      composite: createProgram(gl, VS_POST, FS_COMP),
    };
    this.atlas = createTextAtlas(gl, sentences);
    this.rose = buildRose(gl, this.atlas.rects);
    this.grid = buildSurfaceGrid(gl);
    this.flatStrip = createQuadStrip(gl, 1);
    this.floating = buildFloatingWords(gl, this.flatStrip, this.atlas.rects);
  }

  /** Lowers the resolution on slow devices. */
  reduceQuality() {
    this.quality = Math.max(1, this.quality - 0.35);
  }

  resize() {
    const { gl, canvas } = this;
    const cssPixels = canvas.clientWidth * canvas.clientHeight;
    const scale = Math.min(this.quality, Math.sqrt(3.5e6 / cssPixels)); // cap for large screens
    const width = Math.max(2, Math.round(canvas.clientWidth * scale));
    const height = Math.max(2, Math.round(canvas.clientHeight * scale));
    if (width === canvas.width && height === canvas.height && this.targets.length) return;

    canvas.width = width;
    canvas.height = height;
    this.targets.forEach((target) => target.dispose());
    const w = width >> 2 || 1, h = height >> 2 || 1;
    this.targets = [createRenderTarget(gl, width, height), createRenderTarget(gl, w, h), createRenderTarget(gl, w, h)];

    const aspect = width / height;
    if (Math.abs(aspect - this.wallAspect) > 0.08) {
      this.wall?.dispose();
      this.wall = buildLanguageWall(gl, this.flatStrip, this.atlas.rects, aspect);
      this.wallAspect = aspect;
    }
  }

  /** @param t film time in seconds  @param clock free-running time for idle motion */
  render(t, clock) {
    this.resize();
    const { gl } = this;
    const [scene] = this.targets;
    const camera = getCamera(t, scene.width / scene.height);

    const look = {
      gather: t * 1.08 + 0.55,
      glow: 1 - smoothstep(3.5, 8.5, t),
      dive: smoothstep(12.3, 13.9, t) * (1 - smoothstep(15.6, 17.2, t)),
      fade: smoothstep(0, 1.1, t) * (1 - smoothstep(DURATION - 1.2, DURATION, t)),
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.framebuffer);
    gl.viewport(0, 0, scene.width, scene.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas.texture);

    this.drawFlower(t, clock, camera, look);
    this.drawSentences(t, clock, camera, look);
    this.drawGlow(look);
  }

  drawFlower(t, clock, camera, look) {
    const { gl, grid } = this;
    const { word, fill } = this.programs;

    // Far parts first, so the petals layer correctly.
    const ordered = this.rose.parts
      .map((part) => {
        const bloom = part.type === PART.PETAL
          ? smoothstep(6.2 + (1 - part.k) * 1.7, 9.4 + (1 - part.k) * 2.1, t)
          : smoothstep(6.0, 9.2, t);
        const depth = vec.dot(vec.sub(partCenter(part, bloom), camera.eye), camera.forward);
        return { part, bloom, depth };
      })
      .sort((a, b) => b.depth - a.depth);

    for (const { part, bloom } of ordered) {
      const shape = part.type === PART.LEAF
        ? [part.azimuth, part.t, part.length, part.seed]
        : [part.azimuth || 0, part.k || 0, part.seed, bloom];
      const fillAlpha = smoothstep(part.type === PART.STEM ? 2.0 : 2.6, part.type === PART.STEM ? 6.0 : 6.8, t)
        * (1 - 0.72 * look.dive);

      if (fillAlpha > 0.001) {
        gl.useProgram(fill.program);
        gl.uniformMatrix4fv(fill.u.uVP, false, camera.viewProjection);
        gl.uniform1i(fill.u.uType, part.type);
        gl.uniform4fv(fill.u.uP, shape);
        gl.uniform1f(fill.u.uTime, clock);
        gl.uniform1f(fill.u.uAlpha, fillAlpha);
        gl.uniform3fv(fill.u.uEye, camera.eye);
        gl.bindVertexArray(grid.vao);
        gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0);
      }

      gl.useProgram(word.program);
      gl.uniformMatrix4fv(word.u.uVP, false, camera.viewProjection);
      gl.uniform3fv(word.u.uRight, camera.right);
      gl.uniform3fv(word.u.uUp, camera.up);
      gl.uniform1i(word.u.uType, part.type);
      gl.uniform4fv(word.u.uP, shape);
      gl.uniform1f(word.u.uTime, clock);
      gl.uniform1f(word.u.uGather, look.gather);
      gl.uniform1f(word.u.uGlow, look.glow);
      gl.uniform1f(word.u.uFade, 1);
      gl.uniform1f(word.u.uDim, 1 - 0.82 * look.dive);
      gl.bindVertexArray(part.words.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.rose.vertexCount, part.words.count);
    }
  }

  drawSentences(t, clock, camera, look) {
    const { gl } = this;
    const { billboard } = this.programs;
    gl.useProgram(billboard.program);
    gl.uniformMatrix4fv(billboard.u.uVP, false, camera.viewProjection);
    gl.uniform3fv(billboard.u.uRight, camera.right);
    gl.uniform3fv(billboard.u.uUp, camera.up);
    gl.uniform1f(billboard.u.uTime, clock);

    // Floating around the rose
    gl.uniform1i(billboard.u.uMode, 1);
    gl.uniform1f(billboard.u.uAlpha,
      0.85 * smoothstep(0.2, 1.5, t) * (1 - 0.85 * look.dive) * (1 - 0.35 * smoothstep(25.5, 27.5, t)));
    gl.uniform3f(billboard.u.uCol, 1.0, 0.8, 0.9);
    gl.bindVertexArray(this.floating.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.floating.count);

    // The wall of languages during the dive
    if (look.dive > 0) {
      gl.uniform1i(billboard.u.uMode, 0);
      gl.uniform1f(billboard.u.uM, look.dive);
      gl.uniform1f(billboard.u.uAlpha, 1);
      gl.uniform3f(billboard.u.uCol, 0.84, 0.95, 0.91);
      gl.bindVertexArray(this.wall.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.wall.count);
    }
  }

  drawGlow(look) {
    const { gl } = this;
    const { blur, composite } = this.programs;
    const [scene, a, b] = this.targets;

    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(blur.program);
    gl.viewport(0, 0, a.width, a.height);
    const pass = (from, to, x, y) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform2f(blur.u.uDir, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(scene, a, 1.5 / a.width, 0);
    pass(a, b, 0, 1.5 / a.height);
    pass(b, a, 3 / a.width, 0);
    pass(a, b, 0, 3 / a.height);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, scene.width, scene.height);
    gl.useProgram(composite.program);
    gl.uniform1i(composite.u.uTex, 0);
    gl.uniform1i(composite.u.uBlur, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scene.texture);
    gl.uniform1f(composite.u.uK, (0.24 + 0.16 * look.glow) * (1 - 0.6 * look.dive));
    gl.uniform1f(composite.u.uFade, look.fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

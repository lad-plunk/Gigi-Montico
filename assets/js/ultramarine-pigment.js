/* Material atlas made in memory from the artist's reference photograph. */
(function () {
  'use strict';

  const fragment = `
    precision highp float;
    varying vec3 vWorld, vNormal;
    varying float vMaterial, vDepth;
    uniform sampler2D uRidges, uBlue, uMist, uRose, uGroundShade;
    void main() {
      vec3 n = normalize(vNormal);
      vec2 uv = (abs(n.y) > 0.76) ? vWorld.xz :
        vec2(vWorld.x + .56*vWorld.z, -vWorld.y);
      vec2 swept = uv + vec2(.17*sin(uv.y*1.3), .13*sin(uv.x*1.7));
      vec3 ridge = texture2D(uRidges, swept * vec2(.70,.60)).rgb;
      vec3 blue = texture2D(uBlue, swept * vec2(.19,.23)).rgb;
      vec3 mist = texture2D(uMist, swept*.15).rgb;
      float grain = dot(ridge,vec3(.25,.58,.17));
      vec3 pigment;
      if (vMaterial < .5) {
        float crest = smoothstep(1.2,4.6,vWorld.y + .58*sin(uv.x*1.6));
        pigment = mix(blue, ridge, .13+.79*crest);
        // An interrupted double incision grows out of the printed relief at hand height.
        float channel = abs(vWorld.y - (1.13+.20*sin(uv.x*1.25)+.08*sin(uv.x*3.1)));
        float impression = (1.-smoothstep(.009,.033,channel)) * smoothstep(.12,.32,grain);
        pigment *= 1.-.42*impression;
        pigment += .065*(1.-smoothstep(.008,.023,abs(channel-.041)))*smoothstep(.16,.40,grain);
      } else if (vMaterial < 1.5) {
        pigment = vec3(.018,.055,.073) + ridge*.16;
      } else if (vMaterial < 2.5) {
        float shadow = texture2D(uGroundShade,(vWorld.xz+vec2(12.,22.))/40.).r;
        pigment = mix(mist,vec3(.56,.67,.70),.65)*(.97+.07*grain)*mix(vec3(.51,.58,.73),vec3(1.),shadow);
      } else if (vMaterial < 3.5) {
        pigment = texture2D(uRose, swept*vec2(.73,.47)).rgb * vec3(1.23,.90,.98) + vec3(.12,.008,.028);
      } else {
        pigment = blue*vec3(.51,.49,.65);
      }
      float daylight = .79+.27*dot(n, normalize(vec3(-.43,.78,.44)));
      float occlusion = mix(.84,1.,smoothstep(0.,.85,vWorld.y));
      vec3 color = pigment * daylight * occlusion;
      float haze = .55*(1.-exp(-max(vDepth-8.,0.)*.031));
      gl_FragColor = vec4(mix(color,vec3(.58,.70,.75),haze),1.);
    }`;

  function create(gl, surfaceProgram) {
    const slots = [
      ['uRidges', [205,628,134,205], [41,85,121]],
      ['uBlue',   [183,923,191,383], [17,48,101]],
      ['uMist',   [78,79,546,341],  [123,150,162]],
      ['uRose',   [556,1230,41,104], [150,106,116]]
    ];
    const textures = slots.map(([name, , fallback], index) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array(fallback));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.MIRRORED_REPEAT);
      gl.useProgram(surfaceProgram);
      gl.uniform1i(gl.getUniformLocation(surfaceProgram,name), index);
      return texture;
    });
    const painting = new Image();
    painting.onload = function () {
      if (gl.isContextLost()) return;
      const tile = document.createElement('canvas');
      tile.width=tile.height=256;
      const ctx = tile.getContext('2d');
      slots.forEach(([,crop],i) => {
        ctx.drawImage(painting,...crop,0,0,256,256);
        gl.activeTexture(gl.TEXTURE0+i);
        gl.bindTexture(gl.TEXTURE_2D,textures[i]);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,tile);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      });
      window.dispatchEvent(new Event('resize'));
    };
    painting.src = '../assets/images/soglia-oltremare.jpg';

    const skyProgram = gl.createProgram();
    function attach(type, source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(skyProgram,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,'attribute vec2 position; varying vec2 view; void main(){view=position; gl_Position=vec4(position,0.,1.);}');
    attach(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec2 view;
      uniform vec3 camera;
      uniform sampler2D uMist;
      void main(){
        vec3 ray = normalize(vec3(view.x*camera.z,view.y,1.55));
        float elevation=ray.y*cos(camera.y)+ray.z*sin(camera.y);
        float forward=ray.z*cos(camera.y)-ray.y*sin(camera.y);
        vec2 bearing=vec2(ray.x*cos(camera.x)+forward*sin(camera.x),forward*cos(camera.x)-ray.x*sin(camera.x));
        vec2 skyUV = vec2(atan(bearing.x,bearing.y)*.63662+.5,elevation*1.45+.24);
        vec3 paper=texture2D(uMist,skyUV).rgb;
        vec3 base=mix(vec3(.71,.78,.80),vec3(.39,.53,.60),smoothstep(-.08,.92,elevation));
        float blush=exp(-8.*length(vec2(bearing.x+.22,(elevation-.21)*1.8)))*max(bearing.y,0.);
        gl_FragColor=vec4(mix(base,paper,.40)+vec3(.13,.035,.028)*blush,1.);
      }`);
    gl.linkProgram(skyProgram);
    if (!gl.getProgramParameter(skyProgram,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(skyProgram));
    const position=gl.getAttribLocation(skyProgram,'position');
    const camera=gl.getUniformLocation(skyProgram,'camera');
    gl.useProgram(skyProgram);
    gl.uniform1i(gl.getUniformLocation(skyProgram,'uMist'),2);
    const screen=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,screen);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    function ground(obstacles) {
      const tile = document.createElement('canvas');
      tile.width=tile.height=512;
      const ctx=tile.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,512,512);
      const scale=512/40;
      function trace(outline,x,z) {
        ctx.beginPath();
        outline.forEach(([px,pz],i) => {
          const xy=[(px+x+12)*scale,(pz+z+22)*scale];
          if (i) ctx.lineTo(...xy); else ctx.moveTo(...xy);
        });
        ctx.closePath();
        ctx.fill();
      }
      // Build soft ground shadows once, from the same footprints used for walking.
      for (let j=18;j>=0;j--) {
        const t=j/18;
        ctx.fillStyle='rgba(21,30,43,'+(.055*(1-.45*t))+')';
        obstacles.forEach(poly=>trace(poly,.95*t,-1.22*t));
      }
      const shade=gl.createTexture();
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,shade);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,tile);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.useProgram(surfaceProgram);
      gl.uniform1i(gl.getUniformLocation(surfaceProgram,'uGroundShade'),4);
    }
    return {
      ground,
      sky(state,aspect) {
        gl.useProgram(skyProgram);
        gl.disable(gl.DEPTH_TEST);
        gl.bindBuffer(gl.ARRAY_BUFFER, screen);
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
        gl.uniform3f(camera,state.yaw,state.pitch,aspect);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
      }
    };
  }
  window.UltramarinePigment = {fragment,create};
}());

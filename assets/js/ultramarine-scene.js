(function () {
  'use strict';

  // A small, self-contained WebGL 1 scene. Coordinates are in metres and the
  // same extruded outlines are used both for drawing and collision detection.
  function create(canvas) {
    var gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL is unavailable');
    function shader(type, source) {
      var s = gl.createShader(type);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(vs, fs) {
      var p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    }
    var vertex = [
      'attribute vec3 aPosition; attribute vec3 aNormal; attribute float aMaterial;',
      'uniform vec3 uEye; uniform vec2 uAngle; uniform float uAspect;',
      'varying vec3 vWorld; varying vec3 vNormal; varying float vMaterial; varying float vDepth;',
      'void main(){',
      ' vec3 d=aPosition-uEye; float sy=sin(uAngle.x), cy=cos(uAngle.x);',
      ' float sx=sin(uAngle.y), cx=cos(uAngle.y);',
      ' float right=cy*d.x+sy*d.z; float forward=sy*d.x-cy*d.z;',
      ' float up=cx*d.y-sx*forward; float depth=sx*d.y+cx*forward;',
      ' float near=0.08, far=100.0, f=1.55;',
      ' gl_Position=vec4(right*f/uAspect,up*f,((far+near)*depth-2.0*far*near)/(far-near),depth);',
      ' vWorld=aPosition; vNormal=aNormal; vMaterial=aMaterial; vDepth=depth;',
      '}'
    ].join('\n');
    var fragment = window.UltramarinePigment.fragment;
    var p = program(vertex, fragment), paint = window.UltramarinePigment.create(gl,p), vertices = [], obstacles = [];
    function tri(a,b,c,n,m){ [a,b,c].forEach(function(q){vertices.push(q[0],q[1],q[2],n[0],n[1],n[2],m);}); }
    function quad(a,b,c,d,n,m){tri(a,b,c,n,m);tri(a,c,d,n,m);}
    function prism(outline, bottom, top, m, collision) {
      // Outline is clockwise in XZ; top is a gently irregular crest.
      var center=[0,0]; outline.forEach(function(q){center[0]+=q[0];center[1]+=q[1];}); center[0]/=outline.length;center[1]/=outline.length;
      for(var i=0;i<outline.length;i++){
        var a=outline[i],b=outline[(i+1)%outline.length], dx=b[0]-a[0],dz=b[1]-a[1], len=Math.sqrt(dx*dx+dz*dz);
        var h1=Array.isArray(top)?top[i]:top + .10*Math.sin(i*2.3), h2=Array.isArray(top)?top[(i+1)%outline.length]:top + .10*Math.sin((i+1)*2.3);
        quad([a[0],bottom,a[1]],[b[0],bottom,b[1]],[b[0],h2,b[1]],[a[0],h1,a[1]],[dz/len,0,-dx/len],m);
        tri([center[0],Array.isArray(top)?top.reduce(function(a,b){return a+b;},0)/top.length:top,center[1]],[a[0],h1,a[1]],[b[0],h2,b[1]],[0,1,0],m);
      }
      if(collision) obstacles.push(outline);
    }
    // Sculptural laminae are thick extrusions with folded plan outlines and
    // individually shaped crests. The outlines also drive collision.
    function relief(poly, heights) {
      // Build a rounded, eroded loft while retaining the exact base outline as
      // the collision footprint. Fine crest variation breaks up the silhouette.
      var cx=0,cz=0, ring=[];
      poly.forEach(function(q){cx+=q[0];cz+=q[1];}); cx/=poly.length;cz/=poly.length;
      for(var i=0;i<poly.length;i++){
        var a=poly[i],b=poly[(i+1)%poly.length];
        for(var j=0;j<5;j++){
          var t=j/5, k=i*5+j;
          var ripple=.035*Math.sin(k*2.71)+.025*Math.sin(k*5.19);
          ring.push([a[0]*(1-t)+b[0]*t+ripple,a[1]*(1-t)+b[1]*t+ripple*.7,
            heights[i]*(1-t)+heights[(i+1)%poly.length]*t+.075*Math.sin(k*2.31)+.045*Math.sin(k*4.73)]);
        }
      }
      function point(q, level, k){
        var f=level/7, pinch=1-.16*f+.025*Math.sin(f*7+k*.62)*Math.sin(f*3.14159);
        return [cx+(q[0]-cx)*pinch, q[2]*f, cz+(q[1]-cz)*pinch];
      }
      var crownHeight=heights.reduce(function(sum,value){return sum+value;},0)/heights.length;
      for(var n=0;n<ring.length;n++){
        var next=(n+1)%ring.length, q=ring[n],r=ring[next];
        for(var l=0;l<7;l++){
          var a=point(q,l,n),b=point(r,l,next),c=point(r,l+1,next),d=point(q,l+1,n);
          var dx=b[0]-a[0],dz=b[2]-a[2],len=Math.sqrt(dx*dx+dz*dz)||1;
          quad(a,b,c,d,[dz/len,.12,-dx/len],0);
        }
        var qtop=point(q,7,n),rtop=point(r,7,next);
        tri([cx,crownHeight,cz],qtop,rtop,[0,1,0],0);
      }
      obstacles.push(poly);
    }
    // Aperture is a physical object: its sides stay in perspective on sidestep.
    prism([[-1.47,8.45],[-1.47,8.64],[-1.35,8.64],[-1.35,8.45]],0,[3.62,3.62,3.62,3.62],1,true);
    prism([[1.81,8.45],[1.81,8.64],[1.93,8.64],[1.93,8.45]],0,[3.62,3.62,3.62,3.62],1,true);
    var beam=[[-1.47,8.45],[-1.47,8.64],[1.93,8.64],[1.93,8.45]];
    prism(beam,3.50,[3.62,3.62,3.62,3.62],1,false);
    prism(beam,0,[.055,.055,.055,.055],1,false);
    // Five offset, uneven reliefs form a fan from the threshold; their
    // interleaved edges continue into a winding, open-sided passage.
    relief([[-1.65,6.55],[-1.59,7.12],[-1.30,7.35],[-1.03,7.2],[-.77,7.38],[-.53,7.08],[-.38,6.65],[-.55,6.12],[-1.02,6.02],[-1.46,6.22]],
      [1.7,2.05,2.65,3.22,3.55,3.08,2.62,2.22,2.5,2.15]);
    relief([[-4.9,3.5],[-4.7,4.25],[-3.65,4.5],[-2.75,4.3],[-1.75,4.6],[-.9,4.32],[.22,4.03],[.53,3.52],[.1,3.0],[-1.3,2.95],[-2.8,3.13]],
      [1.4,1.75,2.5,3.18,3.75,3.35,2.8,2.3,2.05,2.45,1.95]);
    relief([[2.5,-2.0],[2.9,-1.3],[3.8,-1.08],[5.1,-1.38],[5.7,-1.9],[5.5,-2.7],[4.3,-2.9],[3.1,-2.74]],
      [1.0,1.35,1.68,1.45,1.15,1.0,1.2,1.05]);
    relief([[-5.0,-2.8],[-4.8,-1.9],[-3.7,-1.6],[-2.6,-1.85],[-1.45,-1.55],[-.65,-1.92],[-.32,-2.5],[-.8,-3.05],[-2.3,-3.25],[-3.8,-3.0]],
      [1.8,2.45,3.25,3.85,3.45,2.8,2.25,2.0,2.5,2.15]);
    relief([[1.15,-6.4],[1.45,-5.8],[2.35,-5.55],[3.5,-5.8],[4.7,-5.5],[5.15,-6.1],[4.85,-6.85],[3.6,-7.05],[2.1,-6.95]],
      [1.7,2.45,3.1,2.65,3.0,2.25,1.75,2.1,1.8]);
    relief([[-4.8,-10.0],[-4.6,-9.3],[-3.6,-9.05],[-2.4,-9.35],[-1.8,-9.0],[-1.2,-9.55],[-1.6,-10.25],[-3.2,-10.5]],
      [1.4,2.0,2.65,2.35,2.9,2.25,1.7,1.5]);
    // A sinuous high ridge draws the visitor toward a cleft between masses.
    relief([[-5.5,-2.3],[-5.1,-1.9],[-4.7,-2.4],[-4.35,-3.7],[-3.85,-4.8],[-3.45,-6.1],[-3.65,-7.3],[-4.1,-8.5],[-4.55,-8.8],[-4.8,-7.9],[-4.45,-6.6],[-4.8,-5.3],[-5.3,-4.1]],
      [2.4,3.1,3.6,4.0,4.5,5.2,5.5,4.9,4.2,3.8,4.4,3.7,3.0]);
    // A slim dark foot carries the small rose-blue form across the light gap.
    prism([[1.48,5.35],[1.47,5.70],[1.70,5.72],[1.73,5.35]],0,[1.05,1.08,1.1,1.03],4,true);
    prism([[1.27,5.32],[1.24,5.74],[1.42,5.83],[1.86,5.72],[1.89,5.35],[1.65,5.22]],.92,[1.55,1.7,1.78,1.61,1.44,1.38],3,true);
    // An open chamber provides a place to turn and look back through the fan.
    quad([-100,-.03,-100],[100,-.03,-100],[100,-.03,100],[-100,-.03,100],[0,1,0],2);
    paint.ground(obstacles);
    var buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    gl.useProgram(p);
    var stride=7*4;
    [['aPosition',3,0],['aNormal',3,12],['aMaterial',1,24]].forEach(function(a){var loc=gl.getAttribLocation(p,a[0]);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,a[1],gl.FLOAT,false,stride,a[2]);});
    var eye=gl.getUniformLocation(p,'uEye'), angle=gl.getUniformLocation(p,'uAngle'), aspect=gl.getUniformLocation(p,'uAspect');
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    // A sparse point cloud supplies atmospheric dust without textures or timers.
    var dustProgram=program([
      'attribute vec3 aDust; uniform vec3 uEye; uniform vec2 uAngle; uniform float uAspect; uniform float uTime;',
      'void main(){vec3 d=aDust-uEye; float phase=fract(uTime*.12+aDust.z*1.73+aDust.x*.39); d.y+=phase*1.8; d.x+=phase*.65+sin(uTime*.65+aDust.z)*.09;',
      'float sy=sin(uAngle.x),cy=cos(uAngle.x),sx=sin(uAngle.y),cx=cos(uAngle.y);',
      'float r=cy*d.x+sy*d.z,f=sy*d.x-cy*d.z,up=cx*d.y-sx*f,depth=sx*d.y+cx*f;',
      'gl_Position=vec4(r*1.55/uAspect,up*1.55,(100.08*depth-16.)/99.92,depth);gl_PointSize=2.;}'
    ].join('\n'), 'precision mediump float; void main(){float d=length(gl_PointCoord-vec2(.5));if(d>.5)discard;gl_FragColor=vec4(.87,.82,.80,.38);}');
    var dust=[]; for(var di=0;di<100;di++){dust.push(-3.7+((di*37)%101)/101*3.1,2.4+((di*19)%83)/83*.8,3.4+((di*43)%103)/103*4.1);}
    var dustBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,dustBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(dust),gl.STATIC_DRAW);
    function segmentDistance(x,z,a,b) {var dx=b[0]-a[0],dz=b[1]-a[1],t=((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz);t=Math.max(0,Math.min(1,t));dx=x-(a[0]+t*dx);dz=z-(a[1]+t*dz);return Math.sqrt(dx*dx+dz*dz);}
    function canWalk(x,z) {
      if (!Number.isFinite(x) || !Number.isFinite(z) || x < -7.7 || x > 7.7 || z < -18.7 || z > 13.7) return false;
      for(var k=0;k<obstacles.length;k++){
        var poly=obstacles[k], inside=false;
        for(var i=0,j=poly.length-1;i<poly.length;j=i++){
          var a=poly[i],b=poly[j];
          if(segmentDistance(x,z,a,b)<.28) return false;
          if(((a[1]>z)!=(b[1]>z)) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
        }
        if(inside) return false;
      }
      return true;
    }
    function render(state) {
      var dpr=Math.min(window.devicePixelRatio||1,1.75), w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);gl.clearColor(.72,.77,.84,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      paint.sky(state,w/h);
      gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      [['aPosition',3,0],['aNormal',3,12],['aMaterial',1,24]].forEach(function(a){var loc=gl.getAttribLocation(p,a[0]);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,a[1],gl.FLOAT,false,stride,a[2]);});
      gl.uniform3f(eye,state.x,1.65,state.z);gl.uniform2f(angle,state.yaw,state.pitch);gl.uniform1f(aspect,w/h);
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/7);
      if(!state.reducedMotion){
        gl.useProgram(dustProgram);gl.bindBuffer(gl.ARRAY_BUFFER,dustBuffer);
        var dl=gl.getAttribLocation(dustProgram,'aDust');gl.enableVertexAttribArray(dl);gl.vertexAttribPointer(dl,3,gl.FLOAT,false,0,0);
        gl.uniform3f(gl.getUniformLocation(dustProgram,'uEye'),state.x,1.65,state.z);
        gl.uniform2f(gl.getUniformLocation(dustProgram,'uAngle'),state.yaw,state.pitch);
        gl.uniform1f(gl.getUniformLocation(dustProgram,'uAspect'),w/h);gl.uniform1f(gl.getUniformLocation(dustProgram,'uTime'),state.time||0);
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,dust.length/3);gl.depthMask(true);gl.disable(gl.BLEND);
      }
    }
    return {render:render,canWalk:canWalk};
  }
  window.UltramarineScene={create:create};
}());

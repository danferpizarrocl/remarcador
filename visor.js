/* Muestra la boleta en un recuadro: se mueve hasta la línea pedida, la marca y la agranda con una lupa. */
(function(root){
  var COLOR='#E4572E';
  function unir(cs){
    return cs.reduce(function(u,c){return {x0:Math.min(u.x0,c.x0),y0:Math.min(u.y0,c.y0),x1:Math.max(u.x1,c.x1),y1:Math.max(u.y1,c.y1)}});
  }
  function redondo(x,a,b,w,h,r){x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}
  /* Trozos de una línea, de izquierda a derecha; los que casi se tocan van juntos. */
  function grupos(l){
    var g=[];
    l.slice().sort(function(a,b){return a.x0-b.x0}).forEach(function(c){
      var u=g[g.length-1];
      if(u&&c.x0-u.x1<(c.y1-c.y0)*.9)g[g.length-1]=unir([u,c]);else g.push(c);
    });
    return g;
  }
  function crear(){
    var cv=document.createElement('canvas'),x=cv.getContext('2d'),est=null,raf=0,W,H,D;
    function dibujar(img,v,lineas,a,modo){
      x.setTransform(D,0,0,D,0,0);x.fillStyle='#E4E7EB';x.fillRect(0,0,W,H);
      x.imageSmoothingQuality='high';
      x.drawImage(img,W/2-v.cx*v.e,H/2-v.cy*v.e,img.width*v.e,img.height*v.e);
      if(!lineas||!a)return;
      var px=function(c){return {x:W/2+(c.x0-v.cx)*v.e,y:H/2+(c.y0-v.cy)*v.e,w:(c.x1-c.x0)*v.e,h:(c.y1-c.y0)*v.e}};
      var m=lineas.map(function(l){var p=px(unir(l));return modo?{x:p.x-4,y:p.y-1.5,w:p.w+8,h:p.h+3}:{x:p.x-5,y:p.y-4,w:p.w+10,h:p.h+8}});
      /* Marcos que se pisan: uno solo que los abarca. */
      var cerca=modo?0:3;
      for(var i=0;i<m.length;i++)for(var j=i+1;j<m.length;j++){
        var p=m[i],q=m[j];
        if(p.x<q.x+q.w+cerca&&q.x<p.x+p.w+cerca&&p.y<q.y+q.h+cerca&&q.y<p.y+p.h+cerca){
          var x0=Math.min(p.x,q.x),y0=Math.min(p.y,q.y);
          m[i]={x:x0,y:y0,w:Math.max(p.x+p.w,q.x+q.w)-x0,h:Math.max(p.y+p.h,q.y+q.h)-y0};m.splice(j,1);i=-1;break;
        }
      }
      x.globalAlpha=a;x.beginPath();x.rect(0,0,W,H);m.forEach(function(p){redondo(x,p.x,p.y,p.w,p.h,6)});
      x.fillStyle='rgba(18,38,63,.32)';x.fill('evenodd');
      x.strokeStyle=COLOR;x.lineWidth=3;x.beginPath();m.forEach(function(p){redondo(x,p.x,p.y,p.w,p.h,6)});x.stroke();
      if(modo){x.globalAlpha=1;return}
      /* Lupa */
      var LW=W-24,gs=lineas.map(grupos),f=Infinity;
      gs.forEach(function(g){
        var s=g.reduce(function(t,c){return t+c.x1-c.x0+(c.y1-c.y0)*.2},0),h=Math.max.apply(null,g.map(function(c){return c.y1-c.y0}));
        f=Math.min(f,(LW-28-(g.length-1)*10)/s,34/h);
      });
      /* La lupa va debajo del marco y se achica si no cabe, para no taparlo. */
      var ly=Math.max.apply(null,m.map(function(p){return p.y+p.h}))+14,alto=gs.reduce(function(t,g){return t+Math.max.apply(null,g.map(function(c){return (c.y1-c.y0)*1.3}))},0);
      f=Math.min(f,Math.max(40,H-8-ly-20)/alto);
      var hs=gs.map(function(g){return Math.max.apply(null,g.map(function(c){return (c.y1-c.y0)*1.3*f}))});
      var lh=hs.reduce(function(s,h){return s+h},0)+20;
      ly=Math.max(8,Math.min(ly,H-lh-8));
      x.shadowColor='rgba(18,38,63,.4)';x.shadowBlur=18;x.shadowOffsetY=6;x.fillStyle='#fff';
      x.beginPath();redondo(x,12,ly,LW,lh,13);x.fill();x.shadowColor='transparent';x.stroke();
      var y=ly+10;
      gs.forEach(function(g,i){
        var der=12+LW-14,pos=[];
        for(var k=g.length-1;k>0;k--){var w=(g[k].x1-g[k].x0+(g[k].y1-g[k].y0)*.2)*f;der-=w;pos[k]=der;der-=10}
        pos[0]=26;
        g.forEach(function(c,k){
          var h=c.y1-c.y0,sx=c.x0-h*.1,sy=c.y0-h*.15,sw=c.x1-c.x0+h*.2,sh=h*1.3;
          x.drawImage(img,sx,sy,sw,sh,pos[k],y+(hs[i]-sh*f)/2,sw*f,sh*f);
        });
        y+=hs[i];
      });
      x.globalAlpha=1;
    }
    /* zona = lo que se ve a lo ancho; sin líneas, se muestra la zona completa. */
    /* modo: 'marcos' marca sin lupa y se acerca a lo marcado; 'todo' marca sin lupa y deja ver la zona completa. */
    function ir(img,zona,lineas,modo){
      cancelAnimationFrame(raf);
      W=cv.clientWidth;H=cv.clientHeight;D=Math.min(devicePixelRatio||1,3);cv.width=W*D;cv.height=H*D;
      var e=(W-20)/(zona.x1-zona.x0),v;
      if(lineas&&modo!=='todo'){var u=unir([].concat.apply([],lineas));if(modo)e=Math.min(e,(H-24)/(u.y1-u.y0));v={e:e,cx:(zona.x0+zona.x1)/2,cy:(u.y0+u.y1)/2+(modo?0:H*.17/e)}}
      else{e=Math.min(e,(H-16)/(zona.y1-zona.y0));v={e:e,cx:(zona.x0+zona.x1)/2,cy:(zona.y0+zona.y1)/2}}
      var de=est&&est.img===img?est.v:null;est={img:img,v:v};
      if(!de||matchMedia('(prefers-reduced-motion:reduce)').matches){dibujar(img,v,lineas,1,modo);return}
      var t0=performance.now();
      (function paso(t){
        var p=Math.min(1,Math.max(0,(t-t0)/420)),s=p*p*(3-2*p),a=Math.min(1,Math.max(0,(t-t0-420)/160));
        dibujar(img,{e:de.e*Math.pow(v.e/de.e,s),cx:de.cx+(v.cx-de.cx)*s,cy:de.cy+(v.cy-de.cy)*s},lineas,a,modo);
        if(a<1)raf=requestAnimationFrame(paso);
      })(t0);
    }
    return {cv:cv,ir:ir,soltar:function(){cancelAnimationFrame(raf);est=null;cv.width=cv.height=0}};
  }
  /* Miniatura: la zona del detalle, cortada al alto pedido. */
  function mini(cv,img,zona){
    /* El detalle completo, tan grande como quepa sin sacar los botones de la pantalla. El rótulo va debajo. */
    var m=(zona.x1-zona.x0)*.03,an=zona.x1-zona.x0+2*m,al=zona.y1-zona.y0+2*m,caja=cv.parentNode,w=Math.floor(Math.min(caja.parentNode.clientWidth-2,Math.max(innerHeight-380,170)*an/al)),h=Math.round(w*al/an),d=Math.min(devicePixelRatio||1,3),e=w/an;
    caja.style.width=w+2+'px';cv.style.height=h+'px';
    cv.width=w*d;cv.height=h*d;
    var x=cv.getContext('2d');x.scale(d,d);x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';
    x.drawImage(img,-(zona.x0-m)*e,-(zona.y0-m)*e,img.width*e,img.height*e);
  }
  root.Visor={crear:crear,mini:mini,unir:unir};
})(this);

/* Copia de datos: un archivo con todas las casas y sus meses. La boleta original no va incluida.
   Es .txt porque Android no deja compartir archivos .json. */
(function(root){
  var FORMATO=1,MES=/^\d{4}-(0[1-9]|1[0-2])$/,DIA=/^\d{4}-\d\d-\d\d$/;
  function crear(todo,version,fecha){
    return new File([JSON.stringify({app:'remarcador',formato:FORMATO,version:version,fecha:fecha,datos:todo},null,1)],'remarcador-copia-'+fecha+'.txt',{type:'text/plain'});
  }
  /* El archivo viene de afuera: se arma todo de nuevo con lo que se reconoce y lo demás se ignora. */
  function malo(){throw {aviso:'Ese archivo está dañado o no es una copia de Remarcador.'}}
  function lista(x){return Array.isArray(x)?x:malo()}
  function num(x){return typeof x==='number'&&isFinite(x)?x:null}
  function txt(x,n){return typeof x==='string'?x.slice(0,n||60):''}
  function id(x){return typeof x==='string'&&x?x.slice(0,60):malo()}
  function cliente(x){return txt(x,12).replace(/\D/g,'')}
  function titular(o,x){
    if(x&&typeof x==='object'){var t={nombre:txt(x.nombre,80),direccion:txt(x.direccion,120),comuna:txt(x.comuna,60)};if(t.nombre||t.direccion)o.titular=t}
  }
  function mes(m){
    if(!m||!MES.test(m.mes))malo();
    var o={mes:m.mes,kwh:num(m.kwh),elec:num(m.elec),total:num(m.total),cargos:{},otros:lista(m.otros||[]).map(function(x){return {nombre:txt(x&&x.nombre),monto:num(x&&x.monto),resta:!!(x&&x.resta)}}),
      principal:!!m.principal,medidores:lista(m.medidores).map(function(x){return {id:id(x&&x.id),nombre:txt(x.nombre,30)||'Remarcador',anterior:num(x.anterior),actual:num(x.actual),serie:txt(x.serie,20)||undefined}})};
    if(!o.medidores.length)malo();
    Calc.CARGOS.forEach(function(c){var v=num((m.cargos||{})[c.id]);if(v!=null)o.cargos[c.id]=v});
    var es=function(i){return i==='principal'&&o.principal||o.medidores.some(function(x){return x.id===i})},p=m.periodo,d=m.medidor,r=m.reparto;
    if(p&&DIA.test(p.desde)&&DIA.test(p.hasta))o.periodo={desde:p.desde,hasta:p.hasta};
    if(cliente(m.cliente))o.cliente=cliente(m.cliente);
    titular(o,m.titular);
    if(es(m.casaRem))o.casaRem=m.casaRem;
    if(m.sinPrincipal)o.sinPrincipal=true;
    if(m.confirmada)o.confirmada=true;
    if(d){o.medidor={n:txt(String(d.n||''),20)};['anterior','actual','cte'].forEach(function(k){if(num(d[k])!=null)o.medidor[k]=d[k]})}
    if(r&&num(r.kwh)!=null&&(r.a==='todos'||[].concat(r.a).every(es))){o.reparto={a:r.a,kwh:r.kwh};if(r.antes===''||r.antes==='nohay')o.reparto.antes=r.antes}
    return o;
  }
  function casa(h){
    if(!h)malo();
    var vistos={},o={id:id(h.id),nombre:txt(h.nombre,30)||'Mi hogar',actual:mes(h.actual),historial:lista(h.historial).map(mes).filter(function(m){return vistos[m.mes]?false:vistos[m.mes]=true})};
    if(cliente(h.cliente))o.cliente=cliente(h.cliente);
    titular(o,h.titular);
    ordenar(o);if(h.pausa)o.pausa=mes(h.pausa);
    return o;
  }
  function ordenar(h){h.historial.sort(function(x,y){return x.mes<y.mes?1:-1})}
  function leer(f){
    if(f.size>2e7)return Promise.reject({aviso:'Ese archivo no es una copia de Remarcador.'});
    return f.text().then(function(t){
      var c,ids={};try{c=JSON.parse(t.replace(/^\uFEFF/,''))}catch(e){}
      if(!c||c.app!=='remarcador'||!c.datos)throw {aviso:'Ese archivo no es una copia de Remarcador.'};
      if(c.formato>FORMATO)throw {aviso:'Esta copia es de una versión más nueva. Actualiza la app y vuelve a intentarlo.'};
      var hs=lista(c.datos.hogares).map(casa);
      if(!hs.length||hs.some(function(h){return ids[h.id]?true:!(ids[h.id]=1)}))malo();
      var o={activo:ids[c.datos.activo]?c.datos.activo:hs[0].id,hogares:hs},fecha=DIA.test(c.fecha)?c.fecha:null;
      if(c.datos.revisionOpcional)o.revisionOpcional=true;
      if(fecha)o.copia=fecha;
      return {fecha:fecha,datos:o};
    },malo).catch(function(e){throw e&&e.aviso?e:{aviso:'Ese archivo está dañado o no es una copia de Remarcador.'}});
  }
  /* Suma a lo que hay las casas y los meses que faltan. Nada de lo que ya está cambia. */
  function sumar(todo,otra){
    var n=JSON.parse(JSON.stringify(todo)),casas=0,meses=0;
    otra.hogares.forEach(function(h){
      var ya=n.hogares.find(function(x){return x.id===h.id});
      if(!ya){n.hogares.push(h);casas++;return}
      h.historial.forEach(function(m){if(!ya.historial.some(function(x){return x.mes===m.mes})){ya.historial.push(m);meses++}});
      ordenar(ya);
    });
    return {datos:n,casas:casas,meses:meses};
  }
  root.Copia={crear:crear,leer:leer,sumar:sumar};
})(this);

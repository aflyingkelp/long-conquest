// Builds geo.js (detailed map art) and rings.json (for the textures).
// npm i world-atlas@2.0.2 sane-topojson@4.0.0 topojson-client@3.1.0 d3-geo@3.1.1 three-globe@2.31.0
import fs from 'fs';
import {createRequire} from 'module';
import {pathToFileURL,fileURLToPath} from 'url';
// run from a folder where the packages above are installed
const require=createRequire(process.cwd()+'/x.js'),topo=require('topojson-client');
const d3=await import(pathToFileURL(process.cwd()+'/node_modules/d3-geo/src/index.js'));
const out=f=>fileURLToPath(new URL(f,import.meta.url));
const t1=require('world-atlas/countries-110m.json'),t5=require('world-atlas/countries-50m.json'),s5=require('sane-topojson/dist/world_50m.json');
const g1=t1.objects.countries.geometries.filter(g=>g.properties.name!=='Antarctica');
const proj=d3.geoNaturalEarth1().fitExtent([[4,4],[996,496]],{type:'FeatureCollection',features:g1.map(g=>topo.feature(t1,g))});
const path=d3.geoPath(proj).digits(2),coarse=d3.geoPath(proj).digits(1),g5=t5.objects.countries.geometries;
const index=new Map(g1.map((g,i)=>[g.properties.name,i]));
const detail=g1.map(g=>path(topo.feature(t5,g5.find(h=>h.properties.name===g.properties.name))));
const extra=g5.filter(g=>!index.has(g.properties.name)&&g.properties.name!=='Antarctica').map(g=>path(topo.feature(t5,g))).filter(Boolean).join('');
const ice=path(topo.feature(t5,g5.find(g=>g.properties.name==='Antarctica')));
// shared borders between playable countries, and coastlines
const who=a=>a&&index.has(a.properties.name)?index.get(a.properties.name):null,borders={};
const arcUse={};const arcs=g=>(g.arcs||[]).flat(Infinity).map(a=>a<0?~a:a);
g5.forEach((g,n)=>new Set(arcs(g)).forEach(a=>(arcUse[a]??=[]).push(n)));
const pairArcs={};for(const[a,us]of Object.entries(arcUse))if(us.length===2){const i=who(g5[us[0]]),j=who(g5[us[1]]);if(i!==null&&j!==null)(pairArcs[Math.min(i,j)+'-'+Math.max(i,j)]??=[]).push(+a)}
for(const k in pairArcs)borders[k]=path(topo.feature(t5,{type:'MultiLineString',arcs:pairArcs[k].map(a=>[a])}))||'';
const rivers=coarse(topo.feature(s5,s5.objects.rivers)),lakes=coarse(topo.feature(s5,s5.objects.lakes));
const sphere=path({type:'Sphere'});
const grat=path(d3.geoGraticule().step([30,30])());
// mountain ranges: [name, lon,lat, lon,lat, ...]
const RANGES=[
['Himalayas',74,35,78,32,81,30.2,84,28.7,88,28,92,28,95.5,29.2],['Karakoram',73.5,36.6,76.5,35.8,79,34.5],['Hindu Kush',66,34.5,69,35.5,72,36.4],['Kunlun',76,37.5,82,36,89,35.8,96,35.5,101,34.5],['Tian Shan',70,41,76,42,80,42.3,86,43,93,43],['Altai',84,50.5,88,49,92,47,97,45.5],['Sayan',90,52.5,95,53,101,52],['Stanovoy',119,56,126,56,133,56.3],['Verkhoyansk',128,71,129,67,133,64,138,62.5],['Chersky',137,69,143,66,150,63],['Kamchatka',157,52,159,55.5,161,59],
['Urals',60,68,59.5,64,59,60,58.5,56,58,53,58.5,51],['Caucasus',38,44.3,42,43.3,45,42.6,48.5,41],['Zagros',45,37,47,34.5,50,32,53,29.5,56.5,27.8],['Elburz',48,37.8,51,36.3,55,36.8],['Taurus',29,37,32,37,35,37.5,38,38.3],['Pontic',33,41.4,37,40.9,41,40.8],['Asir',38,25,40,21,43,17.5,45,14.5],
['Alps',6,44.2,7,45.9,9.5,46.5,12,47,15,47.4],['Pyrenees',-1.7,43,0.5,42.7,3,42.5],['Apennines',8.5,44.5,11,44,13.5,42.3,16,40,16,38.3],['Carpathians',17,48.5,20,49.3,24,48,26,45.7,22.5,45.3],['Balkans',22.5,43.6,25,42.8,27,42.8],['Dinaric Alps',14,45.8,17,43.8,20,42.3],['Scandinavian Mountains',7,60,9,62,13,64,15,66,18,68,21,69.3],
['Atlas',-9.5,30.5,-6,32,-3,33.5,2,35.5,7,35.8],['Ahaggar',4,24.5,6,23.3,8,22.5],['Tibesti',16.5,22,18,21,19.5,20],['Ethiopian Highlands',37,14,39,11,39.5,8,37.5,6.5],['Cameroon Line',9,4.3,10.5,6,12.5,7],['Rift Highlands',29.5,-1,29,-4,30,-7,34,-10],['Drakensberg',27,-32,29,-29.5,30.5,-27,31,-25],
['Alaska Range',-154,61.5,-150,63,-145,63],['Brooks Range',-162,68,-152,68,-142,68.5],['Rocky Mountains',-135,64,-128,59,-122,54,-116,51,-113,47,-110,43,-106,39.5,-105.5,35],['Coast Mountains',-137,59.5,-130,56,-125,51,-122,49],['Cascades',-121.8,49,-121.7,45,-122,41],['Sierra Nevada',-121,40,-119,37.5,-118,35.5],['Sierra Madre',-108,30,-106,26,-103,22,-99,19,-96,17,-92,15.5],['Appalachians',-84.5,34.5,-81,37.5,-78,40,-74,42.5,-70,45.5,-66,48.5],
['Andes',-73,10,-75,6,-77.5,1,-79,-3,-77,-9,-73,-14,-69,-17,-67.5,-22,-69,-28,-70,-33,-71,-39,-72,-45,-73,-50,-70,-54],['Guiana Highlands',-66,5.5,-62,5,-59,4],['Brazilian Highlands',-41,-13,-43.5,-18,-45,-21.5,-49,-26],
['Great Dividing Range',145,-15,146,-20,150,-24,152,-29,150,-34,148,-37,144,-37.5],['Southern Alps',168,-45,170,-43.8,172.5,-42],['New Guinea Highlands',135,-3.7,139,-4.3,143,-5.5,147,-7],['Japanese Alps',137,35.3,138,36.5,140,39,141,42],['Western Ghats',73.5,20,74,16,76,12,77,9],['Annamite',103.5,19.5,106,17,108,14]];
const ranges=RANGES.map(([n,...c])=>{const pts=[];for(let i=0;i<c.length;i+=2)pts.push(proj([c[i],c[i+1]]).map(v=>+v.toFixed(2)));return{n,p:pts}});
const L=(kind,list)=>list.map(([n,lon,lat,size,angle=0])=>({k:kind,n,p:proj([lon,lat]).map(v=>+v.toFixed(1)),s:size,a:angle}));
const labels=[...L('ocean',[['ATLANTIC OCEAN',-38,27,13,-18],['SOUTH ATLANTIC',-18,-30,11],['PACIFIC OCEAN',-142,10,13],['PACIFIC OCEAN',162,26,11],['SOUTH PACIFIC',-120,-34,11],['INDIAN OCEAN',80,-27,12],['ARCTIC OCEAN',-5,80,9],['SOUTHERN OCEAN',40,-63,9]]),
...L('sea',[['Caribbean Sea',-75,15,5],['Gulf of Mexico',-90,25,5],['Mediterranean Sea',18,34.5,4.5,-6],['Black Sea',34,43.3,3],['Caspian Sea',50.5,41.5,3,70],['Arabian Sea',64,15,5.5],['Bay of Bengal',89,14,5],['South China Sea',114,13,4.5],['Coral Sea',155,-17,5],['Tasman Sea',160,-39,5],['Bering Sea',-177,57,5],['Sea of Okhotsk',149,54,4.5],['North Sea',3,56.5,2.6],['Hudson Bay',-86,60,4.5],['Sea of Japan',135,40,3]]),
...L('desert',[['Sahara',8,20,11],['Arabian Desert',49,21,5],['Gobi',105,43,5.5],['Kalahari',22,-23,4.5],['Outback',130,-25,7],['Taklamakan',83,39,3],['Atacama',-69.5,-23,2.4,-80],['Patagonia',-69,-44,4,-75],['Karakum',59,40,2.4]]),
...L('forest',[['Amazon',-63,-4,9],['Congo Basin',22,0,5],['Siberian Taiga',100,62,8],['Boreal Forest',-100,55,6]])];
const deserts=[[8,22,30,9],[24,23,11,8],[47,21,9,8],[104,43,13,5],[22,-23,7,6],[128,-25,13,8],[83,39,7,3],[58,40,7,4],[71,27,4,4],[-69,-23,2,8],[-113,34,6,5],[16,-23,2.5,7]].map(([lon,lat,rx,ry])=>{const c=proj([lon,lat]),e=proj([lon+rx,lat]),n=proj([lon,lat+ry]);return[c[0],c[1],Math.abs(e[0]-c[0]),Math.abs(c[1]-n[1])].map(v=>+v.toFixed(1))});
const geo={proj:{k:proj.scale(),x:proj.translate()[0],y:proj.translate()[1]},detail,extra,ice,borders,rivers,lakes,sphere,grat,ranges,labels,deserts};
fs.writeFileSync(out('../geo.js'),'const GEO='+JSON.stringify(geo)+';\n');
const rings=[];const add=f=>{const g=f.geometry||f;const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];for(let p of polys){if(d3.geoArea({type:'Polygon',coordinates:[p[0]]})>2*Math.PI)p=[p[0].slice().reverse()];let cur=[];const c={moveTo:(x,y)=>cur=[[x,y]],lineTo:(x,y)=>cur.push([x,y]),closePath:()=>{rings.push(cur)},arc(){},beginPath(){}};d3.geoPath(proj,c)({type:'Polygon',coordinates:[p[0]]})}};
g5.forEach(g=>add(topo.feature(t5,g)));
fs.writeFileSync('rings.json',JSON.stringify({rings,scale:proj.scale(),translate:proj.translate()}));
console.log('geo.js',fs.statSync(out('../geo.js')).size,'rings',rings.length,Object.keys(borders).length,detail.filter(d=>!d).length);

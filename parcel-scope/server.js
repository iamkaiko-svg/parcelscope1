const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');
const PORT = process.env.PORT || 3000;

const demos = [
  {
    match: ['123 maple street, austin, tx', '123 maple st, austin, tx', '123 maple'],
    data: {
      id: 'demo-tx-001', demo: true, address: '123 Maple Street', cityStateZip: 'Austin, TX 78704',
      county: 'Travis County', parcelId: '01-0204-0712-0000', updated: 'August 15, 2026',
      assessed: 612400, assessedYear: 2026, market: 648000, rangeLow: 615000, rangeHigh: 681000,
      confidence: 'Medium', change: 3.8,
      listing: { status: 'Active', listedByAgent: true, price: 659000, listedDate: 'August 8, 2026', daysOnMarket: 9, agent: 'Jordan Lee', brokerage: 'Greenline Realty', mls: 'ACT-284019', source: 'Demo MLS/IDX feed' },
      facts: { type: 'Single-family', beds: 3, baths: 2, sqft: 1842, lot: '7,405 sq ft', year: 1987, stories: 1, parking: '2-car garage' },
      taxes: [{year:2025, amount:10382, assessed:598100},{year:2024,amount:9874,assessed:572600},{year:2023,amount:9412,assessed:548000}],
      sales: [{date:'Jun 18, 2019',price:421000,type:'Warranty deed'},{date:'Sep 04, 2012',price:278500,type:'Warranty deed'}],
      comps: [{address:'118 Maple Street',distance:'0.1 mi',sold:'May 2026',price:655000,beds:3,baths:2,sqft:1795},{address:'207 Oak Lane',distance:'0.3 mi',sold:'Apr 2026',price:671500,beds:4,baths:2,sqft:1920},{address:'84 Cedar Court',distance:'0.4 mi',sold:'Mar 2026',price:625000,beds:3,baths:2,sqft:1760}],
      lat: 30.2505, lon: -97.7502
    }
  },
  {
    match: ['456 oak avenue, denver, co', '456 oak ave, denver, co', '456 oak'],
    data: {
      id:'demo-co-002', demo:true, address:'456 Oak Avenue', cityStateZip:'Denver, CO 80206', county:'Denver County', parcelId:'05124-18-032-000', updated:'August 14, 2026',
      assessed:714900, assessedYear:2026, market:769000, rangeLow:730000, rangeHigh:808000, confidence:'Medium', change:5.1,
      listing:{status:'Off market',listedByAgent:false,lastChecked:'August 14, 2026',source:'Demo MLS/IDX feed'},
      facts:{type:'Single-family',beds:4,baths:3,sqft:2260,lot:'6,250 sq ft',year:1948,stories:2,parking:'Detached garage'},
      taxes:[{year:2025,amount:5147,assessed:681200},{year:2024,amount:4982,assessed:659800},{year:2023,amount:4711,assessed:632400}],
      sales:[{date:'Oct 22, 2020',price:625000,type:'Special warranty deed'},{date:'Mar 11, 2014',price:402000,type:'Warranty deed'}],
      comps:[{address:'471 Oak Avenue',distance:'0.1 mi',sold:'Jun 2026',price:782000,beds:4,baths:3,sqft:2310},{address:'390 Birch Street',distance:'0.2 mi',sold:'May 2026',price:748000,beds:3,baths:3,sqft:2180},{address:'512 Elm Way',distance:'0.4 mi',sold:'Apr 2026',price:795000,beds:4,baths:3,sqft:2385}], lat:39.7317,lon:-104.9528
    }
  }
];

function censusLookup(address) {
  return new Promise((resolve, reject) => {
    const u = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=' + encodeURIComponent(address);
    https.get(u, {headers:{'User-Agent':'ParcelScope-Prototype/1.0'}}, r => {
      let body=''; r.on('data',d=>body+=d); r.on('end',()=>{ try { resolve(JSON.parse(body)); } catch(e){ reject(e); } });
    }).on('error', reject);
  });
}

function json(res, code, obj) { res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(obj)); }
function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if(err){res.writeHead(404);return res.end('Not found');}
    const ext=path.extname(file); const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml'};
    res.writeHead(200, {'Content-Type':types[ext]||'application/octet-stream','Cache-Control':'no-store, max-age=0'}); res.end(data);
  });
}

http.createServer(async (req,res)=>{
  const url = new URL(req.url, `http://${req.headers.host}`);
  if(url.pathname==='/api/property'){
    const address=(url.searchParams.get('address')||'').trim();
    if(address.length<5) return json(res,400,{error:'Please enter a complete U.S. address.'});
    const q=address.toLowerCase().replace(/\s+/g,' ').trim();
    const demo=demos.find(d=>d.match.some(m=>q.includes(m)));
    if(demo) return json(res,200,{status:'found',property:demo.data,sources:[{name:'Demo county assessor feed',type:'Assessment & facts'},{name:'Demo recorder feed',type:'Sale history'},{name:'Illustrative valuation model',type:'Market estimate'},{name:'Demo MLS/IDX feed',type:'Listing status & agent'}]});
    try {
      const c=await censusLookup(address); const m=c?.result?.addressMatches?.[0];
      if(!m) return json(res,200,{status:'not_found',input:address,message:'The U.S. Census Geocoder could not match this address. Try adding the city, state, and ZIP code.'});
      return json(res,200,{status:'address_only',normalized:m.matchedAddress,coordinates:m.coordinates,message:'The address was verified, but this prototype does not yet have a free assessor connector for this county.',next:'A county assessor or open-data adapter is required to retrieve parcel facts and official assessed values.'});
    } catch(e) { return json(res,502,{error:'The public address service is temporarily unavailable. Please try a demo address.'}); }
  }
  let file=url.pathname==='/'?'/index.html':url.pathname;
  const safe=path.normalize(file).replace(/^(\.\.[/\\])+/, '');
  serveFile(res,path.join(__dirname,'public',safe));
}).listen(PORT,'0.0.0.0',()=>console.log(`ParcelScope listening on http://0.0.0.0:${PORT}`));

const $ = s => document.querySelector(s);
const money = n => new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0}).format(n);
const form = $('#search'), input = $('#address'), state = $('#state'), results = $('#results');

function escapeHTML(s='') {
  return String(s).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
}
function providerSearch(site, address) {
  return `https://www.google.com/search?q=${encodeURIComponent(`site:${site} "${address}"`)}`;
}
function externalLinks(address, county='County') {
  const safeAddress = escapeHTML(address);
  const assessor = `https://www.google.com/search?q=${encodeURIComponent(`${address} ${county} property assessor official`)}`;
  return `<div class="record-links">
    <a class="record-link" target="_blank" rel="noopener noreferrer" href="${providerSearch('zillow.com', address)}"><span>Zillow<small>View Zestimate and listing page</small></span><span>↗</span></a>
    <a class="record-link" target="_blank" rel="noopener noreferrer" href="${providerSearch('redfin.com', address)}"><span>Redfin<small>View Redfin Estimate and listing page</small></span><span>↗</span></a>
    <a class="record-link" target="_blank" rel="noopener noreferrer" href="${providerSearch('realtor.com', address)}"><span>Realtor.com<small>View property and listing information</small></span><span>↗</span></a>
    <a class="record-link" target="_blank" rel="noopener noreferrer" href="${assessor}"><span>Official property records<small>Find the county assessor website for ${safeAddress}</small></span><span>↗</span></a>
  </div>`;
}

document.querySelectorAll('[data-address]').forEach(b => b.onclick = () => {
  input.value = b.dataset.address;
  form.requestSubmit();
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const address = input.value.trim();
  if (!address) return;
  results.classList.add('hidden');
  state.className = 'state loading';
  state.innerHTML = '<h3>Searching public sources…</h3><p>Matching the address and identifying available jurisdiction records.</p>';
  state.scrollIntoView({behavior:'smooth', block:'center'});
  try {
    const r = await fetch('/api/property?address=' + encodeURIComponent(address), {cache:'no-store'});
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Search failed');
    if (data.status === 'found') {
      state.classList.add('hidden');
      render(data);
      results.classList.remove('hidden');
      results.scrollIntoView({behavior:'smooth'});
    } else {
      const matched = data.normalized || data.input || address;
      state.className = 'state';
      state.innerHTML = `<h3>${data.status === 'address_only' ? 'Address verified' : 'No public-record match found'}</h3>
        <p><strong>${escapeHTML(matched)}</strong></p>
        <p style="margin-top:10px">${escapeHTML(data.message)} ${escapeHTML(data.next || '')}</p>
        <div class="quick-links"><h4>Continue on other property websites</h4>${externalLinks(matched)}</div>`;
    }
  } catch (err) {
    state.className = 'state';
    state.innerHTML = `<h3>Public-record search unavailable</h3><p>${escapeHTML(err.message)}</p>
      <div class="quick-links"><h4>Continue on other property websites</h4>${externalLinks(address)}</div>`;
  }
});

function render(r) {
  const p = r.property;
  $('#propAddress').textContent = p.address;
  $('#location').textContent = `${p.cityStateZip} · ${p.county}`;
  $('#updated').textContent = p.updated;
  $('#market').textContent = money(p.market);
  $('#range').textContent = `Likely range ${money(p.rangeLow)} – ${money(p.rangeHigh)}`;
  $('#confidence').textContent = p.confidence;
  $('#change').textContent = `↑ ${p.change}% past 12 months`;
  $('#assessed').textContent = money(p.assessed);
  $('#assessedYear').textContent = `Tax year ${p.assessedYear}`;
  $('#county').textContent = p.county;
  $('#parcel').textContent = `Parcel ${p.parcelId}`;

  const labels = {type:'Property type',beds:'Bedrooms',baths:'Bathrooms',sqft:'Living area',lot:'Lot size',year:'Year built',stories:'Stories',parking:'Parking'};
  $('#facts').innerHTML = Object.entries(p.facts).map(([k,v]) => `<div class="fact"><small>${labels[k]}</small><strong>${k === 'sqft' ? Number(v).toLocaleString() + ' sq ft' : escapeHTML(v)}</strong></div>`).join('');
  $('#sales').innerHTML = p.sales.map(x => `<div class="row"><span>${x.date}</span><span>${x.type}</span><strong>${money(x.price)}</strong></div>`).join('');
  $('#taxes').innerHTML = p.taxes.map(x => `<div class="row"><span>${x.year}</span><span>${money(x.assessed)} value</span><strong>${money(x.amount)}</strong></div>`).join('');
  $('#comps').innerHTML = p.comps.map(x => `<div class="comp"><span><b>${x.address}</b><small>${x.beds} bd · ${x.baths} ba · ${x.sqft.toLocaleString()} sq ft</small></span><span>${x.sold}<small>${x.distance}</small></span><strong>${money(x.price)}</strong></div>`).join('');

  const l = p.listing || {status:'Unknown', listedByAgent:false};
  $('#listingChecked').textContent = l.lastChecked ? `Checked ${l.lastChecked}` : (l.source || '');
  $('#listingStatus').innerHTML = l.status === 'Active'
    ? `<span class="listing-pill">Actively listed</span><div class="listing-price">${money(l.price)}</div><div class="listing-meta">Listed ${escapeHTML(l.listedDate)} · ${l.daysOnMarket} days on market<br>MLS ID ${escapeHTML(l.mls)}</div><div class="agent-box"><span class="agent-avatar">${escapeHTML((l.agent || 'A').split(' ').map(x => x[0]).join(''))}</span><div><b>${escapeHTML(l.agent)}</b><small>Listing agent · ${escapeHTML(l.brokerage)}</small></div></div>`
    : `<span class="listing-pill off">Not currently listed</span><div class="listing-meta" style="margin-top:14px">No active agent-represented listing was found in the connected demonstration feed. This does not rule out a private or coming-soon sale.</div>`;

  const fullAddress = `${p.address}, ${p.cityStateZip}`;
  $('#recordLinks').innerHTML = externalLinks(fullAddress, p.county).replace('<div class="record-links">','').replace(/<\/div>$/,'');
  $('#sourceList').innerHTML = r.sources.map((s,i) => `<div class="source-item"><span>0${i+1}</span><div><b>${s.name}</b>${s.type}</div></div>`).join('');
}

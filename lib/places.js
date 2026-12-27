/* Countries: code | name | region | extra words that identify it (cities, short names) */
(function (g) {
  const RAW = `
PK|Pakistan|Asia|karachi,lahore,islamabad,rawalpindi,faisalabad,peshawar,multan,sialkot,gujranwala,quetta,sindh,pak
IN|India|Asia|bangalore,bengaluru,mumbai,delhi,new delhi,hyderabad,pune,chennai,gurgaon,gurugram,noida,kolkata,ahmedabad,mohali,jaipur,kochi,chandigarh,coimbatore,indore,thiruvananthapuram
BD|Bangladesh|Asia|dhaka
LK|Sri Lanka|Asia|colombo
NP|Nepal|Asia|kathmandu
CN|China|Asia|beijing,shanghai,shenzhen
HK|Hong Kong|Asia|
TW|Taiwan|Asia|taipei
JP|Japan|Asia|tokyo,osaka,yokohama
KR|South Korea|Asia|seoul,korea
SG|Singapore|Asia|
MY|Malaysia|Asia|kuala lumpur,penang
ID|Indonesia|Asia|jakarta
PH|Philippines|Asia|manila,cebu,makati
TH|Thailand|Asia|bangkok
VN|Vietnam|Asia|hanoi,ho chi minh
KZ|Kazakhstan|Asia|almaty
UZ|Uzbekistan|Asia|tashkent
AE|United Arab Emirates|Middle East|uae,dubai,abu dhabi,sharjah
SA|Saudi Arabia|Middle East|ksa,riyadh,jeddah,dammam
QA|Qatar|Middle East|doha
KW|Kuwait|Middle East|
BH|Bahrain|Middle East|manama
OM|Oman|Middle East|muscat
JO|Jordan|Middle East|amman
LB|Lebanon|Middle East|beirut
IL|Israel|Middle East|tel aviv,jerusalem,haifa,tlv,tel-aviv,herzliya,ramat gan,petah tikva
TR|Turkey|Middle East|türkiye,turkiye,istanbul,ankara
EG|Egypt|Africa|cairo
MA|Morocco|Africa|casablanca,rabat
TN|Tunisia|Africa|tunis
NG|Nigeria|Africa|lagos,abuja
KE|Kenya|Africa|nairobi
GH|Ghana|Africa|accra
ZA|South Africa|Africa|cape town,johannesburg
GB|United Kingdom|Europe|harlow,uk,england,scotland,wales,great britain,london,manchester,edinburgh,birmingham,bristol,belfast,glasgow,cardiff,leeds,liverpool,nottingham,sheffield,newcastle,brighton,northern ireland,southampton
IE|Ireland|Europe|dublin,cork,galway
DE|Germany|Europe|deutschland,duitsland,bochum,duisburg,chemnitz,north rhine-westphalia,berlin,munich,münchen,hamburg,frankfurt,cologne,köln,stuttgart,düsseldorf,leipzig,nuremberg,hannover,nürnberg,dresden,dortmund,bonn,bremen,karlsruhe,mannheim,aachen,kassel,ulm,münster,augsburg,potsdam,magdeburg,bavaria,bayern,mülheim
FR|France|Europe|paris,lyon,toulouse,bordeaux,nantes,lille,marseille
ES|Spain|Europe|madrid,barcelona,valencia,malaga,españa,seville,bilbao
PT|Portugal|Europe|lisbon,porto,lisboa,braga,coimbra,aveiro
IT|Italy|Europe|milan,rome,italia,turin,torino,milano,roma,bologna
NL|Netherlands|Europe|amsterdam,rotterdam,utrecht,eindhoven,nederland,the netherlands,holland,the hague,den haag,delft,groningen,hengelo,leiden,tilburg,breda,arnhem,nijmegen,almere,hertogenbosch,den bosch,enschede,zwolle
BE|Belgium|Europe|brussels,brussel,bruxelles,ghent,gent,antwerp,antwerpen,leuven
LU|Luxembourg|Europe|
CH|Switzerland|Europe|zurich,zürich,geneva,schweiz,suisse,bern,basel,lausanne,zug,nyon,winterthur,st. gallen
AT|Austria|Europe|vienna,österreich,wien,graz,linz,salzburg
SE|Sweden|Europe|stockholm,gothenburg,malmö
NO|Norway|Europe|oslo
DK|Denmark|Europe|copenhagen,aarhus
FI|Finland|Europe|helsinki
IS|Iceland|Europe|reykjavik,reykjavík
PL|Poland|Europe|warsaw,krakow,kraków,wroclaw,wrocław,gdansk
CZ|Czechia|Europe|czech republic,prague,brno
SK|Slovakia|Europe|bratislava
HU|Hungary|Europe|budapest
RO|Romania|Europe|bucharest,cluj
BG|Bulgaria|Europe|sofia
GR|Greece|Europe|athens
HR|Croatia|Europe|zagreb
SI|Slovenia|Europe|ljubljana
RS|Serbia|Europe|belgrade
UA|Ukraine|Europe|kyiv,kiev,lviv
EE|Estonia|Europe|tallinn
LV|Latvia|Europe|riga
LT|Lithuania|Europe|vilnius
CY|Cyprus|Europe|limassol,nicosia
MT|Malta|Europe|
AM|Armenia|Europe|yerevan
GE|Georgia (country)|Europe|tbilisi
US|United States|North America|usa,u.s.,united states of america,new york,nyc,san francisco,sf,bay area,los angeles,seattle,austin,boston,chicago,denver,atlanta,dallas,houston,miami,washington,philadelphia,san diego,san jose,palo alto,mountain view,california,texas,florida,virginia,colorado,massachusetts,illinois,ohio,michigan,pennsylvania,north carolina,arizona,utah,oregon,maryland,new jersey,minnesota,tennessee,nationwide,indianapolis,indiana,portland,sunnyvale,santa clara,santa monica,menlo park,redwood city,irvine,nashville,pittsburgh,sacramento,salt lake city,detroit,minneapolis,orlando,tampa,jacksonville,connecticut,wisconsin,missouri,kentucky,alabama,oklahoma,north dakota,south dakota,south carolina,alaska,nevada,idaho,iowa,kansas,arkansas,louisiana,nebraska,new hampshire,west coast,east coast
CA|Canada|North America|toronto,vancouver,montreal,ottawa,calgary,ontario,british columbia,quebec,alberta,waterloo,kitchener,burnaby,edmonton,winnipeg,mississauga,halifax,nova scotia,manitoba,saskatchewan,québec
MX|Mexico|North America|mexico city,guadalajara,monterrey,cdmx
CR|Costa Rica|North America|san josé
BR|Brazil|South America|brasil,sao paulo,são paulo,rio de janeiro
AR|Argentina|South America|buenos aires
CO|Colombia|South America|bogota,bogotá,medellin
CL|Chile|South America|santiago
PE|Peru|South America|lima
UY|Uruguay|South America|montevideo
AU|Australia|Oceania|sydney,melbourne,brisbane,perth,canberra,adelaide,hobart,new south wales,nsw,queensland
NZ|New Zealand|Oceania|auckland,wellington,christchurch
SV|El Salvador|North America|san salvador
GT|Guatemala|North America|
HN|Honduras|North America|
NI|Nicaragua|North America|
PA|Panama|North America|
DO|Dominican Republic|North America|santo domingo
PR|Puerto Rico|North America|
JM|Jamaica|North America|
EC|Ecuador|South America|quito
BO|Bolivia|South America|
PY|Paraguay|South America|
VE|Venezuela|South America|caracas
ET|Ethiopia|Africa|addis ababa
UG|Uganda|Africa|kampala
TZ|Tanzania|Africa|
RW|Rwanda|Africa|kigali
SN|Senegal|Africa|dakar
DZ|Algeria|Africa|algiers
CM|Cameroon|Africa|
CI|Ivory Coast|Africa|abidjan
ZM|Zambia|Africa|lusaka
ZW|Zimbabwe|Africa|harare
IQ|Iraq|Middle East|baghdad
AZ|Azerbaijan|Asia|baku
KH|Cambodia|Asia|phnom penh
MM|Myanmar|Asia|yangon
MN|Mongolia|Asia|
AF|Afghanistan|Asia|kabul
AL|Albania|Europe|tirana
MK|North Macedonia|Europe|skopje
BA|Bosnia and Herzegovina|Europe|bosnia,sarajevo
ME|Montenegro|Europe|
MD|Moldova|Europe|chisinau
BY|Belarus|Europe|minsk
RU|Russia|Europe|moscow`;
  const list = RAW.trim().split('\n').map(l => {
    const [code, name, region, extra] = l.split('|');
    return { code, name, region, words: [name.toLowerCase()].concat(extra ? extra.split(',') : []) };
  });
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  list.forEach(c => {
    c.re = new RegExp('(^|[^\\p{L}])(?:' + c.words.map(esc).join('|') + ')(?![\\p{L}])', 'iu');
  });
  // "Austin, TX": a two-letter US state after a comma. Two-letter clashes with countries are left out.
  const STATE = /,\s*(AK|AL|AR|AZ|CA|CO|CT|DC|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\b/;
  const REGION_WORDS = {
    'Asia': /\b(asia|apac|south asia)\b/i, 'Middle East': /\b(middle east|mena|emea|gcc|gulf)\b/i,
    'Africa': /\b(africa|emea|mena)\b/i, 'Europe': /\b(europe|european union|eu|emea|eea|cet|dach|european)\b/i,
    'North America': /\b(north america|americas|nafta|n?amer)\b/i,
    'South America': /\b(south america|latin america|latam|americas)\b/i, 'Oceania': /\b(oceania|apac|anz)\b/i
  };
  // Places written another way round: "Remote - TX; Remote - FL", "UT - Cottonwood Heights", "Burnaby, CAN".
  const STATE2 = /(?:remote\s*-\s*|^|;\s*)(AK|AL|AR|AZ|CO|CT|DC|FL|GA|HI|IA|ID|IL|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)(?= - |;|$| Metro)/i;
  const THREE = { PAK: 'PK', IND: 'IN', CAN: 'CA', GBR: 'GB', DEU: 'DE', NLD: 'NL', AUS: 'AU', CRI: 'CR', PHL: 'PH', POL: 'PL', ESP: 'ES', FRA: 'FR', ITA: 'IT', IRL: 'IE', SGP: 'SG', MEX: 'MX', BRA: 'BR', ARG: 'AR', COL: 'CO', NZL: 'NZ' }, THREE_RE = new RegExp('(?:^|[^A-Za-z])(' + Object.keys(THREE).join('|') + ')(?![A-Za-z])', 'g');
  function parse(text) {
    const t = String(text || '');
    const codes = list.filter(c => c.re.test(t)).map(c => c.code);
    if (t.length < 200) for (const m of t.matchAll(THREE_RE)) if (!codes.includes(THREE[m[1]])) codes.push(THREE[m[1]]);
    if (t.length < 400 && STATE2.test(t) && !codes.includes('US')) codes.push('US');
    if ((STATE.test(t) || /(^|[^A-Za-z])US(?![A-Za-z])/.test(t)) && !codes.includes('US')) codes.push('US');
    const regions = Object.keys(REGION_WORDS).filter(r => REGION_WORDS[r].test(t));
    const worldwide = /\b(world\s?wide|anywhere|global(ly)?|international)\b/i.test(t);
    return { codes, regions, worldwide };
  }
  g.Places = { list, parse, regions: Object.keys(REGION_WORDS), byCode: Object.fromEntries(list.map(c => [c.code, c])) };
})(typeof window === 'undefined' ? globalThis : window);

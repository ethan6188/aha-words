const fs=require('fs'), path=require('path'), db=require('./db');
const root=path.join(__dirname,'../data/raw');
const sources=new Map();
function add(word, source, rank){word=word.trim().toLowerCase(); if(!word || word.length<2 || /[^a-z' -]/.test(word)) return; const set=sources.get(word)||new Set(); set.add(source); sources.set(word,set);}
function readLines(file,source){if(!fs.existsSync(file)) return; fs.readFileSync(file,'utf8').split(/\r?\n/).forEach((line,i)=>{if(line.startsWith('#'))return; const head=line.split(',')[0].trim(); if(head) add(head,source,i+1);});}
readLines(path.join(root,'ngsl.csv'),'ngsl'); readLines(path.join(root,'ngsl-spoken.csv'),'ngsl-spoken');
readLines(path.join(root,'oxford-repo/The_Oxford_3000.txt'),'oxford');
const xlsx=path.join(root,'frequency/Frequency List.xlsx');
if(fs.existsSync(xlsx)){try{const XLSX=require('xlsx'), rows=XLSX.utils.sheet_to_json(XLSX.readFile(xlsx).Sheets[XLSX.readFile(xlsx).SheetNames[0]],{header:1}); rows.forEach((r,i)=>{const w=String(r[1]||r[0]||'').trim(); if(i&&w&&w.toLowerCase()!=='word') add(w,'frequency',i);});}catch(e){console.warn('frequency import skipped',e.message)}}
const insert=db.prepare('INSERT INTO words(word,sources,rank) VALUES(?,?,?) ON CONFLICT(word) DO UPDATE SET sources=excluded.sources'); const progress=db.prepare('INSERT OR IGNORE INTO progress(word_id) VALUES(?)'); const tx=db.transaction(()=>{for(const [w,set] of sources){const info=insert.run(w,JSON.stringify([...set]),null); const id=info.lastInsertRowid || db.prepare('SELECT id FROM words WHERE word=?').get(w).id; progress.run(id);}}); tx();
const scenarios=[['Stand-up','I’ll send a quick follow-up after the meeting.','我会在会议后快速跟进。',['work','email']],['Daily sync','Could you walk me through the latest change?','你能带我过一下最近的改动吗？',['work','speaking']],['Clarifying','Just to make sure I understood, do you mean…?','我确认一下，你的意思是……？',['conversation']],['Polite pushback','I see your point, but I have a slightly different take.','我明白你的观点，但我的看法略有不同。',['work','conversation']],['Planning','Let’s circle back on this tomorrow morning.','我们明早再回到这个话题。',['work']]];
const ins=db.prepare('INSERT INTO sessions(scenario,phrase,translation,tags) VALUES(?,?,?,?)'); db.prepare('DELETE FROM sessions').run(); scenarios.forEach(x=>ins.run(x[0],x[1],x[2],JSON.stringify(x[3])));
console.log(`Seeded ${sources.size} unique words`);

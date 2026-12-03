import test from 'node:test';import assert from 'node:assert/strict';import {readFile,readdir} from 'node:fs/promises';
test('HTML y módulos comparten versión explícita para evitar mezclar caché tras restaurar',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');const version=html.match(/js\/app\.js\?v=([^"']+)/)?.[1];assert.ok(version);assert.match(html,new RegExp('styles\\.css\\?v='+version));
 for(const name of await readdir(new URL('../js/',import.meta.url))){if(!name.endsWith('.js'))continue;const source=await readFile(new URL('../js/'+name,import.meta.url),'utf8');for(const [,path] of source.matchAll(/from\s+['"](\.\/[^'"]+)['"]/g))assert.equal(path.split('?v=')[1],version,name+' '+path);}
});

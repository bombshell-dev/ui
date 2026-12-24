import { createEngine } from './engine.ts';

const e = await createEngine(40, 10);
e.parse(`<div class=app>
  <div class=header>Title <b>bold</b></div>
  <div class=main><div class=side>side bar items here</div><div class=body>The quick brown fox jumps over the lazy dog again and again</div></div>
  <div class=status>ok</div>
</div>`);
e.doc.addStyleSheet(`
body { height: 100% }
.app { display: flex; flex-direction: column; height: 100% }
.header { background-color: rgb(30 30 40); padding: 0 1px }
.main { display: flex; flex: 1 }
.side { width: 10px; border-right: 1px solid gray }
.body { flex: 1; padding: 1px }
.status { border: 1px solid white; padding: 0 1px }
`);
const bytes = e.frame(0);
console.log(e.grid());
console.log('bytes', bytes.length, 'second frame bytes', e.frame(16).length);

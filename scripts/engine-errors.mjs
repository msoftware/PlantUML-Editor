import { render, close } from './engine-probe.mjs';
for (const [n, s] of Object.entries({
  seqerr: '@startuml\nAlice -> \nBob : x\n@enduml',
  clserr: '@startuml\nclass A {\n  +x\n}}\nfoo bar baz\n@enduml',
  empty: '@startuml\n@enduml',
  nostart: 'Alice -> Bob',
  include: '@startuml\n!include nofile.puml\nA -> B\n@enduml',
})) {
  try {
    const svg = await render(s);
    console.log('###', n, svg.length, svg.slice(0, 120).replace(/\n/g, ' '));
    console.log(
      [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)]
        .map((m) => m[1])
        .slice(0, 8)
        .join(' | '),
    );
  } catch (e) {
    console.log('### ERR', n, String(e).slice(0, 200));
  }
}
await close();

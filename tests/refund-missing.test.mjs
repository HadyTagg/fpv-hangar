import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';
import React from 'react';

test('missing purchase renders preserved refund draft and disabled submit without purchase controls',async()=>{
 let source=readFileSync(new URL('../components/return-editor.tsx',import.meta.url),'utf8');
 source=source.replace(/^import .*;$/gm,'');
 source="const money=n=>'£'+(n/100).toFixed(2);\n"+source;
 const js=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}}).outputText.replace('"react/jsx-runtime"',JSON.stringify(import.meta.resolve('react/jsx-runtime')));
 const {ReturnEditor}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const draft={amount:1234,date:'2026-11-17',notes:'Keep my refund notes',returns:{m:1}};
 const html=renderToStaticMarkup(React.createElement(ReturnEditor,{p:undefined,s:{},value:draft,onDiscard(){}}));
 assert.match(html,/Purchase deleted/);assert.match(html,/Keep my refund notes/);assert.match(html,/£12.34/);assert.match(html,/disabled=""[^>]*>Record refund/);assert.match(html,/Discard refund/);assert.equal(draft.returns.m,1);
});

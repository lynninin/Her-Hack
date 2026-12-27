import test from 'node:test';
import assert from 'node:assert/strict';
import {formatVisualLabel,readableTextColor,contrastRatio} from '../frontend/animations/labelTypography.js';
test('reported shell formula is displayed with readable integral, pi and superscripts',()=>{
  assert.deepEqual(formatVisualLabel('2 * pi * int_0^1 x(x - x^2) dx'),{math:true,text:'2 · π · ∫₀¹ x(x − x²) dx'});
});
test('ordinary programming labels are left as provided',()=>{
  assert.deepEqual(formatVisualLabel('A.next -> B'),{math:false,text:'A.next -> B'});
  assert.deepEqual(formatVisualLabel('int count = 3'),{math:false,text:'int count = 3'});
});
test('text colors preserve at least 4.5 contrast on light and dark backgrounds',()=>{
  for(const background of ['#fffef8','#6cab4e','#162e20','#fafafa','#a1800b','rgb(109,171,78)']){
    const chosen=readableTextColor(background,'#fffef8');
    assert.ok(contrastRatio(background,chosen)>=4.5, background + ' ' + chosen);
  }
});
test('variable integral bounds from the reported screenshot are rendered',()=>{
  assert.equal(formatVisualLabel('F(u) = int_0^u cos(t) dt').text,'F(u) = ∫₀ᵘ cos(t) dt');
  assert.equal(formatVisualLabel('F(u) = \\int_{0}^{u} cos(t) dt').text,'F(u) = ∫₀ᵘ cos(t) dt');
  assert.equal(formatVisualLabel('d/du [ F(u) ] = cos(u)').text,'d/du [ F(u) ] = cos(u)');
  assert.equal(formatVisualLabel('y = cos(t)').text,'y = cos(t)');
});
test('animation uses a single family and weight for all labels, including formulas',async()=>{
  const {readFileSync}=await import('node:fs');
  const css=readFileSync(new URL('../frontend/animations/animation.css',import.meta.url),'utf8');
  const renderer=readFileSync(new URL('../frontend/animations/visualRenderer.js',import.meta.url),'utf8');
  assert.match(css,/\.stage svg text\s*\{[^}]*font-family: var\(--kf-type\)[^}]*font-weight: 400/);
  assert.doesNotMatch(css,/text\[data-formula/);
  assert.doesNotMatch(renderer,/data-formula/);
  assert.match(renderer,/const fontSize = 22/);
});
test('physics labels use actual Greek and indexed symbols without touching code',async()=>{
 const {formatVisualLabel}=await import('../frontend/animations/labelTypography.js');
 assert.equal(formatVisualLabel('theta1','Physics').text,'θ₁');
 assert.equal(formatVisualLabel('m2','Physics').text,'m₂');
 assert.equal(formatVisualLabel('m2','Computer Science').text,'m2');
});

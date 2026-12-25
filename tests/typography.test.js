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

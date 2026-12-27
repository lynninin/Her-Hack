import test from 'node:test'
import assert from 'node:assert/strict'
import { formatAcademicText as f } from '../frontend/shared/academicNotation.js'
test('raw integral spelling and incomplete screenshot are formatted without inventing missing bounds or text',()=>{
  assert.equal(f('2*pi*integral(x *','Mathematics'),'2 · π · ∫ (x · ')
  assert.equal(f('2*pi*integral(x * (x-x^2)) dx','Mathematics'),'2 · π · ∫ (x · (x − x²)) dx')
  assert.equal(f('F(u) = integral_0^u cos(t) dt','Calculus'),'F(u) = ∫₀ᵘ cos(t) dt')
  assert.equal(f('The integral of f(x) is shown.','Mathematics'),'The integral of f(x) is shown.')
})
test('math and physics equations use appropriate symbols, including variable subscripts and derivative primes',()=>{
  assert.equal(f('F_net = m*a','Physics'),'Fₙₑₜ = m · a')
  assert.equal(f('v = lambda*f','Physics'),'v = λ · f')
  assert.equal(f('a = 9.8 m/s^2','Physics'),'a = 9.8 m/s²')
  assert.equal(f("f'(x) = sqrt(x) + 2*pi",'Mathematics'),'f′(x) = √(x) + 2 · π')
  assert.equal(f('\\frac{1}{2} * pi','Mathematics'),'½ · π')
  assert.equal(f('1/2','Math'),'½')
  assert.equal(f('x <= 3','Mathematics'),'x ≤ 3')
})
test('chemical notation preserves stoichiometric coefficients, element symbols and ionic charge',()=>{
  assert.equal(f('2H2 + O2 -> 2H2O','Chemistry'),'2H₂ + O₂ → 2H₂O')
  assert.equal(f('SO4^2-','Chemistry'),'SO₄²⁻')
  assert.equal(f('Ca2+','Chemistry'),'Ca²⁺')
  assert.equal(f('Cells make ATP from glucose C6H12O6.','Biology'),'Cells make ATP from glucose C₆H₁₂O₆.')
})
test('computer science and inline code keep operators and identifiers',()=>{
  for(const x of ['int x = a*b','x^2','x<=3','A.next -> B','std::cout << x']) assert.equal(f(x,'Computer Science'),x)
  assert.equal(f('Use `x^2` in code but x^2 in the equation.','Math'),'Use `x^2` in code but x² in the equation.')
  assert.equal(f('In 2026, year 1/2 of the programme.','Humanities'),'In 2026, year 1/2 of the programme.')
})
test('parenthesized exponents and typed infinity use academic glyphs',()=>{
  assert.equal(f('(1/2)x · e^(2x) − (1/4)e^(2x) + C','Calculus'),'½x · e²ˣ − ¼e²ˣ + C')
  assert.equal(f('x → oo','Calculus'),'x → ∞')
  assert.equal(f('x -> -inf','Mathematics'),'x → −∞')
  assert.equal(f('e^(-2x)','Math'),'e⁻²ˣ')
  assert.equal(f('x -> oo','Computer Science'),'x -> oo')
})
test('LaTeX function names from generated derivations become standard notation',()=>{
 assert.equal(f('\\ln(x) = \\ln(b/a)','Calculus'),'ln(x) = ln(b/a)')
 assert.equal(f('\\sin(x) + \\cos(x)','Math'),'sin(x) + cos(x)')
})
test('duplicate underscores and partially formatted subscripts do not remain in scientific labels',()=>{
 assert.equal(f('m, v__x','Physics'),'m, vₓ');
 assert.equal(f('v_ₓ','Physics'),'vₓ');
 assert.equal(f('v_{x}','Physics'),'vₓ');
 assert.equal(f('v__x','Computer Science'),'v__x');
});

// Values in the student's answer box. Check both serialized reports, as a worksheet does.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "../../src/math_engine.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadMathEngineWasm();

function key(checker, js, dsl, answer, response, given, letters) {
  const item = {id:"equiv", text:{en:"Write an equivalent expression using 1, 2, 3 and x."},
    answer, show_as:response?.kind==="mixed"?"mixed":"math", check: checker === "js" ? "return "+js+";" : dsl, response};
  if(given) item.given=given;
  if(letters) item.letters=letters;
  const pack = {checker, langs:["en"],problem:[item]};
  const [check] = checker === "js" ? K.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
  assert.ok(check.ok, checker+" "+JSON.stringify(check.notes));
  const result = JSON.parse(JSON.stringify(check));
  return text => K.gradeTyped(item, text, {language:"en", sourceLanguage:"en", result});
}
for (const checker of ["js","dsl"]) {
  test(checker+" keys give credit for equivalent expressions without rounding or changing domains", () => {
    const correct=key(checker,'P("x").add(P("x")).add(2)','P("x")+P("x")+2','2x + 2');
    for (const s of ["2x+2","2(x+1)","(1+x)*2","2+2x","x+x+2","4(x+1)/2","2.0x+2.00"]) {
      assert.equal(correct(s),"right",s);
    }
    for (const s of ["2x+3","2X+2","2y+2","2(x-1)","2x+2+0.00000000000000001","2x+2+y-y","2x+2+1/0",
        "2x+2+0/(x-2)","(2x^2+2x)/x","(2x+2)*x^0","(2x+2)+((x-x)^0-1)","$2x+2","2x+2°","2x+2=0","2x+2+",
        "2x+2+(x+x)^99999999","2x+2+(a+b+c+d+e+f+g+h+i+j+k+l)^20","(2x+2)(x/x)","2x+2+x^9999999999*0"]) {
      assert.equal(correct(s),"notYet",s);
    }
    const quad=key(checker,'P("x").pow(2).sub(1)','P("x")^2-1','x^2 - 1');
    for(const s of ["x²−1","-1+x^2","(x-1)(x+1)","x*x-1","(x²−1)(x²+1)/(x²+1)"])assert.equal(quad(s),"right",s);
    for(const s of ["-x²-1","x^2+1","x²-1+(x²-1)/(x+1)-x+1","x²-1+((1/x)/(1/x))-1"])assert.equal(quad(s),"notYet",s);
  });
  test(checker+" keys can require expanded writing",()=>{
    const grade=key(checker,'P("x").add(1).mul(2)','(P("x")+1)*2','2x + 2',{kind:"expanded"});
    assert.equal(grade("2+2x"),"right");
    assert.equal(grade("x+x+2"),"expanded");
    assert.equal(grade("2(x+1)"),"expanded");
    assert.equal(grade("2(x-1)"),"notYet");
  });
}

test("the factoring task still requires factors even after serializing the check",()=>{
  const grade=key("js",'P(1,0,-1).factored()',null,'(x-1)(x+1)');
  assert.equal(grade("(1+x)(x-1)"),"right");
  assert.equal(grade("x²−1"),"factored");
  assert.equal(grade("x²+1"),"notYet");
});

test("plain algebra respects variables, rational holes and typed equation structure",()=>{
  const checks=[
    ["x/3 + 2y",["(x+6y)/3","2y+\\frac{x}{3}"],["0.333333333333333x+2y","X/3+2y","x/3+2"]],
    ["x²−y²",["(x+y)(x-y)"],["(x-y)^2","(x+y)(x+y)"]],
    ["πr²",["r*r*π","\\pi r^2"],["3.14r²","πR²"]],
    ["2\\sqrt{2}x",["x√8","√2x+√2x"],["2.8284x","2√(2x)"]],
    ["1/(x-1)",["-1/(1-x)","(x-1)/(x-1)^2"],["(x+1)/(x^2-1)","(x^2-1)/((x-1)^2*(x+1))"]],
    ["x+2y=6",["2x+4y=12","y=3-x/2","6=2y+x"],["x-2y=6","x+2y-6","x+2y=6=x","0=0"]],
    ["x > 2",["2 < x","-2x < -4","3x+1>7"],["x < 2","x ≥ 2","-2x > -4"]],
    ["\\cos 2x",["cos(2x)","1-2sin^2(x)","cos^2(x) - sin^2(x)"],["cos(x)","sin(2x)","1+2sin^2(x)"]],
  ];
  for(const [answer,yes,no] of checks)for(const typed of [...yes,...no]) {
    assert.equal(K.typedFits({answer,show_as:"math"},typed,{result:{ok:true}}),yes.includes(typed),answer+" from "+typed);
  }
  for(const item of [{answer:"2x + 2",show_as:"text"},{answer:"2x + 2",choices:["2x + 2","2x + 3"],show_as:"math"}]){
    assert.equal(K.typedFits(item,"2(x+1)",{result:{ok:true}}),false);
  }
});

for (const checker of ["js","dsl"]) {
  test(checker+" serialized reports enforce factoring and preserve interval boundaries",()=>{
    const factor=key(checker,'P(1,0,-1).factored()','P(1,0,-1).factored()','(x-1)(x+1)');
    assert.equal(factor("(1+x)(x-1)"),"right");
    assert.equal(factor("x²-1"),"factored");
    const grade=key(checker,'P(1,0,-4).where(">",0)','solve_ineq(P(1,0,-4),0,">")',"x < -2 or x > 2");
    for (const s of ["(-∞,-2) ∪ (2,∞)","x>2 or x<−2","2<x or -2>x",String.raw`(-\infty,-2) \cup (2,\infty)`]) assert.equal(grade(s),"right",s);
    for(const s of ["x<-2","x<-2 or x≥2","(-∞,-2] ∪ (2,∞)","x>2 or y<-2","x=2","∅"]) assert.equal(grade(s),"notYet",s);
  });
  test(checker+" serialized reports keep the requested written denominator",()=>{
    const p={id:"over",text:{en:"Write 3/4 with denominator 12."},answer:"9/12",show_as:"fraction",
      check:checker==="js"?"return Fraction(3,4).over(12);":"Fraction(3,4).over(12)"};
    const pack={checker,langs:["en"],problem:[p]};
    const [result]=checker==="js"?K.checkPack(pack):reportToKitResults(wasm.checkPackJson(pack));
    assert.ok(result.ok,JSON.stringify(result.notes));
    assert.equal(K.gradeTyped(p,"9/12",{result}),"right");
    assert.equal(K.gradeTyped(p,"3/4",{result}),"denominator");
    assert.equal(K.gradeTyped(p,"10/12",{result}),"notYet");
  });
}

test("a missing pattern slot needs evidence for that position",()=>{
  assert.equal(String(K.runCheck('return Pattern(["?","a","?","a"]).period;').value),"1");
  assert.ok(K.runCheck('return Pattern(["?","a","b","?","a","b"]).period;').error);
});
for (const checker of ["js", "dsl"]) {
  test(checker + " ratios preserve the requested parts and allow customary separators", () => {
    const expr = "Ratio(12,20).simplest()";
    const item = {id:"ratio",text:{en:"Give 12 to 20 in simplest terms."},answer:"3:5",show_as:"text",
      check:checker==="js" ? "return " + expr + ";" : expr};
    const pack = {checker,langs:["en"],problem:[item]};
    const [r] = checker==="js" ? K.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
    assert.ok(r.ok, JSON.stringify(r.notes));
    const result = JSON.parse(JSON.stringify(r));
    for (const part of ["3:5","3 to 5","3 a 5","3/5"]) assert.equal(K.gradeTyped(item,part,{result}),"right",part);
    for (const part of ["6:10","5:3","60%","3:5:1"]) assert.equal(K.gradeTyped(item,part,{result}),"notYet",part);
    assert.equal(K.gradeTyped({...item,answer:"3:05"},"3 to 5"), "notYet");
  });
}

test("keyboard pi is available when a math key uses the circle constant", () => {
  const options = {result:{ok:true}};
  for (const [answer, equivalent, wrong] of [
    ["9π","9*pi","9*p*i"],["9\\pi","9pi","9P*i"],["πr²","pi*r^2","p*i*r^2"],["p*i","p*i","π"]
  ]) {
    const item = {answer,show_as:"math"};
    assert.equal(K.gradeTyped(item,equivalent,options),"right",equivalent);
    assert.equal(K.gradeTyped(item,wrong,options),"notYet",wrong);
  }
});

test("vector products keep their dimension, orientation and order", () => {
  const v = 'Vector(1,2,3).cross(Vector(4,5,6))';
  const expr = s => K.runCheck("return " + s + ";");
  assert.equal(expr(v).error,undefined);
  assert.ok(K.same("<-3, 6, -3>",expr(v).value,"math"));
  assert.ok(K.same("1",expr("Vector(3,4).cross(Vector(2,3))").value));
  for (const s of ['Point(1,2,3).cross(Point(4,5,6))','Vector(1,2).cross(Vector(1,2,3))',
    'Vector(1,2,3,4).cross(Vector(1,2,3,4))']) assert.ok(expr(s).error,s);
});

test("augmented matrix rank distinguishes inconsistent and dependent equations", () => {
  for (const [rows, key] of [
    [[[1,1,10],[2,2,20]],"infinitely many"], [[[1,1,10],[2,2,21]],"none"],
    [[[0,1,7],[1,1,10]],"one"], [[[0,1,7],[0,2,14],[0,0,0]],"infinitely many"],
    [[[0,1,7],[0,2,14],[0,0,1]],"none"]
  ]) assert.equal(K.runCheck("return Matrix("+JSON.stringify(rows)+").solutionType();").value,key);
});

for (const checker of ["js","dsl"]) {
  test(checker+" serialized matrices and vectors preserve shape and rational entries", () => {
    const grade = key(checker,"Matrix([[2,2],[3,4]]).inverse()","inv(Matrix([[2,2],[3,4]]))","[[2,-1],[-3/2,1]]");
    for(const text of ["[[2, -1], [-1.5, 1]]",String.raw`\begin{bmatrix}2 & -1\\-\frac{3}{2} & 1\end{bmatrix}`]) assert.equal(grade(text),"right",text);
    for(const text of ["[[2, -1], [1, -3/2]]","[2,-1,-3/2,1]","[[2,-1],[-1.5,1,0]]","[[2,-1],[$-1.5,1]]"]) assert.equal(grade(text),"notYet",text);
    const vector=key(checker,"Vector(1,2,3).times(F(1,2))","Vector(1,2,3)/2","<1/2, 1, 3/2>");
    for(const text of ["⟨0.5,1,1.5⟩","(1/2,1,1.5)","<1/2,1,3/2>"]) assert.equal(vector(text),"right",text);
    for(const text of ["<1,1/2,3/2>","<1/2,1>","<1,1,1>","1/2,1,3/2"]) assert.equal(vector(text),"notYet",text);
  });
}

test("root candidates must satisfy the original sign and denominator", () => {
  for(const [expr, key] of [
    ['solve("abs",P("x-2"),3)',"-1, 5"],['solve("abs",P("x-2"),-3)',"∅"],
    ['solve("sqrt",P("x+2"),P("x"))',"2"],['solve("sqrt",P("x+2"),-1)',"∅"],
    ['solve("ratio",P("x^2-4"),P("x-2"),0)',"-2"],
    ['solve("ratio",P("x^2-1"),P("x-1"),2)',"∅"],
    ['solve("ratio",P("x^2-1"),P("x-1"),4)',"3"]
  ]) {
    const r=K.runCheck("return "+expr+";");
    assert.ok(!r.error, r.error);
    assert.ok(K.same(key,r.value,"math"),expr+" -> "+key);
  }
  for(const expr of ['solve("ratio",P("x"),P(0),2)','solve("sqrt",P("x"),P("y"))',
    'solve("abs",P("x"))','solve("ratio",P("x"),P("x"),1)']) assert.ok(K.runCheck("return "+expr+";").error,expr);
});

for (const checker of ["js","dsl"]) {
  test(checker+" verifies all shifts and periods of a trigonometric answer", () => {
    const grade = key(checker,"acos.all(0)","acos.all(0)","π/2 + πk");
    for (const answer of ["π/2 + πk", "π/2 + πn", "x = -π/2 + πn", "π/2 + 2πk, 3π/2 + 2πk"]) {
      assert.equal(grade(answer), "right", answer);
    }
    for (const answer of ["π/2","π/2 + 2πn","π/2 + πk²","90° + 180°k","π/2 + π/2 k"]) {
      assert.equal(grade(answer), "notYet", answer);
    }
  });
  test(checker+" verifies domains of each piece and the arbitrary constant", () => {
    const exp='Piecewise([P("x+1"),P("x").where("<",2)],[5,P("x").where(">=",2)])';
    const grade = key(checker,exp,exp,"x+1 if x<2; 5 if x>=2");
    assert.equal(grade("5 if x ≥ 2; 1+x if x < 2"),"right");
    assert.equal(grade(String.raw`\begin{cases} x+1 & x<2 \\ 5 & x\ge 2 \end{cases}`),"right");
    assert.equal(grade("x+1 if x≤2; 5 if x>2"),"notYet");
    assert.equal(grade("x+1 if x<2; 6 if x>=2"),"notYet");
    const family = key(checker,'P("3x^2").integral()','P("3x^2").integral()',"x^3+C");
    for(const a of ["k+x³","x³+K","x^3+C"])assert.equal(family(a),"right",a);
    for(const a of ["x^3","x^3+5","x^3+y","x^3+2C","x^3+c+K"])assert.equal(family(a),"notYet",a);
  });
  test(checker+" respects labels, multiplicity and values inside sorted groups", () => {
    const grade=key(checker,'Groups({even:[2,2*2],odd:[1,3]})','Groups(record("even",[2,2*2],"odd",[1,3]))',"even: 2, 4; odd: 1, 3");
    for(const a of ["odd: 3, 1; even: 2, 4","Even: 4, 2; Odd: 1, 3"])assert.equal(grade(a),"right",a);
    for(const a of ["even: 2, 3; odd: 1, 4","even: 4, 2; even: 3, 1","odd: 2, 4; even: 1, 3"])assert.equal(grade(a),"notYet",a);
    const bag=key(checker,'AnyOrder([1,1,1+1])','AnyOrder([1,1,1+1])',"1, 1, 2");
    assert.equal(bag("2, 1, 1"),"right");
    assert.equal(bag("2, 2, 1"),"notYet");
  });
}

test("adversarial identities, holes, proportions, and requested factorization", () => {
  for (const [answer, student, expected, shape] of [
    ["(x-y)^2", "(y-x)^2", "right"],
    ["(x-1)(x-2)(x-3)", "0", "notYet"],
    ["(x^2-4)/(x-2)", "x+2", "notYet"],
    ["(x^2-1)/(x-1)", "(x+1)(x-1)^2/(x-1)^2", "right"],
    ["cos(2x)", "1-2sin^2(x)", "right"],
    ["tan(x)*cos(x)", "sin(x)", "notYet"],
    ["x/3=4/5", "5x=12", "right"],
    ["x/y=2/3", "3x=2y", "notYet"],
    ["(x-2)(x+3)", "(2-x)(-x-3)", "right", "factored"],
    ["(x-1)(x+1)^2", "(x^2-1)(x+1)", "factored", "factored"],
    ["x^2=y^2","x=y","notYet"],
    ["(x-1)^2=0","x=1","notYet"],
    ["2(x+1)", "x+x+2", "expanded", "expanded"],
    ["x^2+1", "x*x+1", "expanded", "expanded"],
    ["(x^2+1)(x^2+4)", "x^4+5x^2+4", "factored", "factored"],
    ["(x-1)^7", "(x-1)^7", "right", "factored"],
    ["2(x+15000)", "2(x+15000)", "right", "factored"],
  ]) {
    const problem={answer, show_as:"math", response:shape ? {kind:shape} : undefined};
    assert.equal(K.gradeTyped(problem,student,{result:{ok:true}}),expected,student+" for "+answer);
  }
});

for (const checker of ["js","dsl"]) {
  test(checker+" verifies the original higher-degree equation with every exclusion",()=>{
    const xm=n=>["Subtract","x",n], mul=(a,b)=>["Multiply",a,b];
    const cubic=mul(xm(2),mul(xm(3),xm(4)));
    const verify=(left,answer,expr,requires=[])=>{
      const item={id:"q",text:{en:"Find all the real roots using 1, 2, 3, 4, 5 and 6."}, answer,
        check:checker==="js"?"return "+expr+";":expr,
        math:{operation:"solve",domain:"real",variable:"x",statement:["Equal",left,0],requires}};
      const pack={checker,langs:["en"],problem:[item]};
      const [r]=checker==="js"?K.checkPack(pack):reportToKitResults(wasm.checkPackJson(pack));
      return r;
    };
    const all='P("x-2").mul(P("x-3")).mul(P("x-4")).roots()';
    const two='P("x-2").mul(P("x-4")).roots()';
    const correct=verify(cubic,"2, 3, 4",all);
    assert.equal(correct.ok,true, JSON.stringify(correct.notes));
    assert.equal(verify(cubic,"2, 4",two).ok,false);
    const removed=verify(mul(cubic,["Power",xm(3),2]),"2, 4",two,[["NotEqual","x",3]]);
    assert.equal(removed.ok,true,JSON.stringify(removed.notes));
    assert.equal(verify(["Divide",mul(cubic,xm(3)),xm(3)],"2, 3, 4",all).ok,false);
    assert.equal(verify(["Subtract",["Power","x",4],["Power","x",2]],"-1, 0, 1",'P("x^4-x^2").roots()').ok,true);
    assert.equal(verify(["Add",["Power","x",4],1],"∅",'SetOf(P("x^4+1").roots())').ok,true);
    assert.equal(verify(["Power","x",9],"0",'P("x").roots()').ok,false);
    assert.equal(verify(["Add",["Subtract",["Power","x",5],"x"],1],"∅",'SetOf(P("x^4+1").roots())').ok,false);
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" preserves the requested arithmetic operation and its operands",()=>{
    for (const [code,answer,yes,no] of [
      ["Sum(2,3)","2+3",["3+2"],["5","4+1","5+0"]],
      ["Product(2,Sum(1,3))","2 × (1 + 3)",["(3+1)*2","2(1+3)"],["8","2+6","2×1+3","2(2+2)"]],
      ["Difference(3,1)","3-1",["-1+3"],["2","1-3"]],
      ["Quotient(3,2)","3/2",["3÷2","\\frac{3}{2}"],["1.5","6/4","2/3"]],
      ["Power(2,3)","2^3",["2³"],["8","2×2×2"]],
      ['expanded("3.12")',"3+0.1+0.02",["0.1+0.02+3"],["3.12","3+0.12"]],
      ['Product(2,"x")',"2x",["x*2"],["x+x","2y"]]
    ]) {
      const source=code.startsWith("expanded")?code:code.replace(/\b2\b/,"given.two").replace(/\b3\b/,"given.three");
      const grade=key(checker,source,source,answer,undefined,code.startsWith("expanded")?undefined:{two:2,three:3});
      for (const a of [answer,...yes]) assert.equal(grade(a),"right",a);
      for (const a of no) assert.equal(grade(a),"notYet",a);
    }
  });
  test(checker+" verifies notation with renamed or shifted bound variables",()=>{
    const integral='Integral(P("x^2"),"x",1,3)';
    const I=key(checker,integral,integral,"\\int_1^3 x^2 dx");
    for (const a of ["∫_1^3 t² dt","\\int_0^2 (u+1)^2 du"])assert.equal(I(a),"right",a);
    for (const a of ["26/3","∫_1^3 x² dt","∫_0^2 t² dt"])assert.equal(I(a),"notYet",a);
    const series='Sigma(P("2i-1"),"i",1,3)';
    const S=key(checker,series,series,"\\sum_{i=1}^3 (2i-1)");
    for (const a of ["Σ_{k=0}^2 (2k+1)","∑_{j=1}^3 (2j-1)"])assert.equal(S(a),"right",a);
    for (const a of ["9","Σ_{k=1}^3 2k-1","∑_{j=1}^2 (2j-1)"])assert.equal(S(a),"notYet",a);
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" distinguishes vertex, standard and long-division answers after serialization",()=>{
    const vertex='P("x^2-6x+10").vertexForm()';
    const V=key(checker,vertex,vertex,"(x-3)^2+1");
    for(const text of ["1+(x-3)^2","(x-3)² + 1"])assert.equal(V(text),"right",text);
    for(const text of ["x²-6x+10","(x-3)(x-3)+1","(x+3)^2+1"])assert.equal(V(text),"notYet",text);
    const standard='P("x^2-3x+2").standard()';
    const S=key(checker,standard,standard,"x^2-3x+2");
    assert.equal(S("x²−3x+2"),"right");
    for(const text of ["2-3x+x²","(x-1)(x-2)","x²-2x-x+2"])assert.equal(S(text),"notYet",text);
    const divided='P("x^3-x-1").dividedBy(P("x-2"))';
    const D=key(checker,divided,divided,"x^2+2x+3+5/(x-2)");
    for(const text of ["x^2+2x+3 R 5","5/(x-2)+3+2x+x^2","x²+2x+3+\\frac{10}{2x-4}"])assert.equal(D(text),"right",text);
    for(const text of ["x^2+2x+3 R 4","(x^3-x-1)/(x-2)","x²+2x+(3x-1)/(x-2)","x²+x+x+3+5/(x-2)"])assert.equal(D(text),"notYet",text);
  });
  test(checker+" anyForm rejects key expressions with removable holes",()=>{
    const pack=answer=>({checker,langs:["en"],problem:[{id:"q",text:{en:"Compute x plus 1."},answer,show_as:"math",
      check:checker==="js"?'return P("x").add(1).anyForm();':'(P("x")+1).anyForm()'}]});
    const checked=answer=>(checker==="js"?K.checkPack(pack(answer)):reportToKitResults(wasm.checkPackJson(pack(answer))))[0];
    assert.equal(checked("1+x").ok,true);
    assert.equal(checked("(x^2-1)/(x-1)").ok,false);
    assert.equal(checked("x+1+0/x").ok,false);
  });
}

for(const checker of ["js","dsl"]) {
  test(checker+" distinguishes a proper mixed number from an equal improper fraction",()=>{
    const grade=key(checker,'F(7).div(3)','7/3',"2 1/3",{kind:"mixed"});
    for(const s of ["2 1/3","2 2/6"])assert.equal(grade(s),"right",s);
    for(const s of ["7/3","1 4/3","0 7/3"])assert.equal(grade(s),"mixed",s);
    assert.equal(grade("2 2/3"),"notYet");
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" scientific notation preserves significant trailing zeroes",()=>{
    const item={id:"q",text:{en:"Round 299792458 to 2 significant figures. Write in scientific notation."},
      answer:"3.0 × 10^8",show_as:"scientific",response:{kind:"scientific",figures:2},
      check:checker==="js"?"return significant(299792458,2);":"significant(299792458,2)"};
    function check(answer){
      const pack={checker,langs:["en"],problem:[{...item,answer}]};
      return (checker==="js"?K.checkPack(pack):reportToKitResults(wasm.checkPackJson(pack)))[0];
    }
    const result=check(item.answer);
    assert.equal(result.ok,true,JSON.stringify(result.notes));
    const grade=text=>K.gradeTyped(item,text,{result});
    for(const text of ["3.0×10⁸","3.0*10^8","3.0 \\times 10^{8}"])assert.equal(grade(text),"right",text);
    for(const text of ["3×10^8","3.00×10^8","30×10^7","0.30×10^9","300000000"]){
      assert.equal(grade(text),"scientific",text);
      assert.equal(check(text).ok,false,text);
    }
    assert.equal(grade("3.1×10^8"),"notYet");
    const stated=K.statedOf(item);
    assert.equal(K.show(stated.value,item.show_as,stated.style),"3.0 × 10^8");
    assert.equal(K.tex(stated.value,item.show_as,stated.style),"3.0 \\times 10^{8}");
    assert.equal(check("3.0 × 10^{8").ok,false);
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" an open exact form accepts an unsimplified radical but never a rounded distance",()=>{
    const length='Point(2,1).distance(Point(5,4)).anyForm()';
    for(const answer of ["3√2","√18"]) {
      const grade=key(checker,length,length,answer);
      for (const s of ["√18","3√2","√2+2√2","6/√2","\\frac{6}{\\sqrt{2}}"])assert.equal(grade(s),"right",s);
      for (const s of ["4.24","4.242640687119285","√19","-√18","√18+0/x","$√18","3√2+1/0","3√2+(2^64)^64"])assert.equal(grade(s),"notYet",s);
    }
  });
}

for(const checker of ["js","dsl"]) {
  test(checker+" recognizes a family after substitution and keeps the integration variable fixed", () => {
    const grade=key(checker,'P("6x").mul(P("x^2+1").pow(2)).integral()','(P("6x")*P("x^2+1")^2).integral()',"(x^2+1)^3+C");
    for (const s of ["k+(x²+1)³","x^6+3x^4+3x^2+K","x^6+C+3x^4+3x^2+1"]) assert.equal(grade(s),"right",s);
    for (const s of ["(x^2+1)^3","(x^2+1)^3+y","(x²+1)³+2K","(x^2+1)^3+x+C","(x^2+1)^3+0/x+C","(x^2+1)^3+K-K+C"]) assert.equal(grade(s),"notYet",s);
    const variable=key(checker,'P("3k^2").integral()','P("3k^2").integral()',"k^3+C");
    for(const s of ["k^3+k","k+k³","K³+K","k³+0/k+C"])assert.equal(variable(s),"notYet",s);
    assert.equal(variable("k^3+K"),"right");
  });
}

test("fractions respect order of operations in powers and chained division", () => {
  const grade = (answer,s) => K.gradeTyped({answer,show_as:"math"},s);
  for (const [key,good,bad] of [
    ["x/6", "x/2/3", "x/(2/3)"],["3x/2", "x/(2/3)", "x/2/3"],
    ["3x/2", String.raw`x\div 2/3`, "x/6"],["2x/9","2/3^2*x","(2/3)^2*x"],
    ["x/2", "x*2^-1", "x^-1/2"]
  ]){
    assert.equal(grade(key,good),"right",key+" / "+good);
    assert.equal(grade(key,bad),"notYet",key+" / "+bad);
  }
});

for (const checker of ["js","dsl"]) {
  test(checker+" reads equivalent clock times and distinguishes a clock face from a time of day",()=>{
    const clock = key(checker,'Time(3-1,11*5,"p.m.")','Time(3-1,11*5,"p.m.")',"2:55 p.m.");
    for(const a of ["2:55 p.m.","2:55pm","02:55 PM","14:55"])assert.equal(clock(a),"right",a);
    for(const a of ["2:55","2:55am","14:55pm","02:55","$14:55","14:5.5","14:60"])assert.equal(clock(a),"notYet",a);
    const face = key(checker,"Time(2+2,6*5)","Time(2+2,6*5)","4:30");
    for(const a of ["4:30 p.m.","4:30 am","4:3","16:30"])assert.equal(face(a),"notYet",a);
    const point=key(checker,'Point(3,given.data[3-1])','Point(3,given.data[3-1])',"(3,0.75)",undefined,{data:["0.5","1.25","0.75"]});
    assert.equal(point("(3,3/4)"),"right");
    assert.equal(point("(0.75,3)"),"notYet");
  });
}

for(const checker of ["js","dsl"]){
  test(checker+" checks variables and excluded values in rational formulas with several letters",()=>{
    const grade=key(checker,'P("x^2-y^2").div(P("x-y").pow(2))','P("x^2-y^2")/P("(x-y)^2")','(x+y)/(x-y)');
    for(const s of ["-(y+x)/(y-x)","(x²-y²)/(x-y)²","(x+y)/(x-y)+0/(x-y)^3",
        "((x-y)^2*(y+x))/((x-y)^3)","(x+y)/(x-y)+0/(x²+y²+1)"])assert.equal(grade(s),"right",s);
    for(const s of ["(x+y)/(y-x)","(x+y)/(x-y)+0/y","(x+y)/(x-y)+0/(x+y)","(x+y)/(x-y)+0/(x²+y²-1)",
        "(x+y)/(x-y)+0/(x²-y²)","(x+y)/(x-y)+0/(x²+1-y²)","(x+y)/(x-y)+0/z",
        "(x+y)/(x-y)+0/(x*y-x*y)","(x+y)/(x-y)+0/(x-y+0.00000000000001)"])assert.equal(grade(s),"notYet",s);
    const prod=key(checker,'F(1).div(P("x").mul(P("y")))','1/P("xy")','1/(xy)');
    for(const s of ["1/x/y","1/y/x","xy/(x²y²)","1/x * 1/y"])assert.equal(prod(s),"right",s);
    for(const s of ["1/x*y","1/x/y + 0/(x-y)", "1/(xy) + 0/(x²+y²-1)"])assert.equal(prod(s),"notYet",s);
  });
  test(checker+" treats indexed and Greek variables as independent names",()=>{
    const grade=key(checker,'P("θ_0").add(P("ω").mul(P("t")))','P("θ_0")+P("ωt")','θ_0 + tω');
    for(const s of ["θ_0+tω",String.raw`\theta_{0}+t\omega`,"ϑ_0+ωt"])assert.equal(grade(s),"right",s);
    for(const s of ["θ+tω","θ_0+tΩ","θ_0+tw","θ_0+tω+x_1-x_1"])assert.equal(grade(s),"notYet",s);
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" reads Unicode powers in polynomial inputs and expanded keys",()=>{
    const grade=key(checker,'P("x³+x²").derivative()','P("x³+x²").derivative()',"3x²+2x",{kind:"expanded"});
    assert.equal(grade("2x+3x^2"),"right");
    assert.equal(grade("3x+2x²"),"notYet");
    assert.equal(grade("x(3x+2)"),"expanded");
  });
  test(checker+" accepts a repeated factor written out by the student, with the exact multiplicity",()=>{
    const grade=key(checker,'P("x^2+2x+1").factored()','P("x^2+2x+1").factored()',"(x+1)^2",{kind:"factored"});
    for(const s of ["(1+x)(x+1)","(-1-x)(-x-1)","(1+x)²"]) assert.equal(grade(s),"right",s);
    for(const s of ["(x+1)","(x+1)²(x+1)","(x-1)(x+1)"]) assert.equal(grade(s),"notYet",s);
    for(const s of ["x²+2x+1","(x+1+0)(x+1)"]) assert.equal(grade(s),"factored",s);
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" preserves names, derivative orientation, and inverses in equations",()=>{
    const f=key(checker,'Equation("f(x)",P("2x").add(1))','Equation("f(x)",P("2x")+1)',"f(x)=2x+1");
    for(const s of ["f(x)=1+2x","f(x)=2(x+1/2)","1+x+x=f(x)"]) assert.equal(f(s),"right",s);
    for(const s of ["fx=2x+1","f*x=1+2x","f(y)=2x+1","g(x)=2x+1","f(x)=2x+1+0/x","f(X)=2x+1"])assert.equal(f(s),"notYet",s);
    const inv=key(checker,'Equation(P("x"),P("2y+1")).solvedFor("y","f^{-1}(x)")','Equation(P("x"),P("2y+1")).solvedFor("y","f^{-1}(x)")',"f^{-1}(x)=(x-1)/2");
    for(const s of ["f⁻¹(x)=x/2-1/2","f^-1(x)=0.5(x-1)"])assert.equal(inv(s),"right",s);
    for(const s of ["x/f=(x-1)/2","f(x)=(x-1)/2","f⁻¹(y)=(x-1)/2","f⁻¹(x)=x-1/2"])assert.equal(inv(s),"notYet",s);
    const dy=key(checker,'Equation("dy/dx",P("x^3+x^2").derivative())','Equation("dy/dx",P("x^3+x^2").derivative())',"dy/dx=3x^2+2x");
    for(const s of ["dy/dx=x(3x+2)","\\frac{dy}{dx}=2x+3x²"])assert.equal(dy(s),"right",s);
    for(const s of ["dx/dy=3x²+2x","y/x=3x²+2x","d*y/d*x=3x²+2x","dy/dx=x(3x+2)+0/x"])assert.equal(dy(s),"notYet",s);
  });
  test(checker+" checks principal radicals on the same domain and logarithm bases",()=>{
    const radius=key(checker,'Equation(P("A"),P("r").pow(2).mul(PI)).solvedFor("r")',
      'Equation(P("A"),P("r")^2*PI).solvedFor("r")',"r=\\sqrt{\\frac{A}{\\pi}}");
    for(const s of ["r=√(A/π)","r=(A/π)^(1/2)","r=sqrt(A/pi)","r=√(πA)/π","r=\\sqrt{A}/\\sqrt{\\pi}"])assert.equal(radius(s),"right",s);
    for(const s of ["r=-√(A/π)","r=√A/π","r=√(A²/(πA))","r=√(A/π+0/(A-1))","r=∛(A/π)","r=√(A/π)/(-1)","r=√(A/π)+0","r=√(A/π)%"])assert.equal(radius(s),"notYet",s);
    const log=key(checker,'Equation(pow(3,P("x")),2).solvedFor("x")','Equation(3^P("x"),2).solvedFor("x")',"x=\\log_{3}2");
    for(const s of ["x=ln(2)/ln(3)","x=log_3(2)","x=\\frac{\\log 2}{\\log 3}"])assert.equal(log(s),"right",s);
    for(const s of ["x=ln(3)/ln(2)","x=0.63093","x=log_2(3)","x=ln(2)/ln(3)+0/x","x=ln(2)/ln(3)=x"])assert.equal(log(s),"notYet",s);
  });
  test(checker+" splits a log of letters only where the problem says they are above zero",()=>{
    const js='Equation(P("A"),P("P").mul(exp(P("r").mul(P("t"))))).solvedFor("t")';
    const dsl='Equation(P("A"),P("P")*exp(P("r")*P("t"))).solvedFor("t")';
    const AP={A:"positive",P:"positive"};
    // A and P may be below zero together, where ln A and ln P have no value and ln(A/P) has one.
    const whole=key(checker,js,dsl,"t = \\frac{\\ln\\left(\\frac{A}{P}\\right)}{r}");
    assert.equal(whole("t=ln(A/P)/r"),"right");
    for(const s of ["t=(ln A - ln P)/r","t=ln(A)/r-ln(P)/r","t=ln(P/A)/r"])assert.equal(whole(s),"notYet",s);
    for(const answer of ["t = \\frac{\\ln A - \\ln P}{r}","t = \\frac{\\ln\\left(\\frac{A}{P}\\right)}{r}"]){
      const split=key(checker,js,dsl,answer,undefined,undefined,AP);
      for(const s of ["t=(ln A - ln P)/r","t=ln(A/P)/r","t=ln(A)/r-ln(P)/r"])assert.equal(split(s),"right",answer+": "+s);
      assert.equal(split("t=ln(P/A)/r"),"notYet");
    }
    const root=key(checker,'root(P("x").pow(2))','root(P("x")^2)',"x",undefined,undefined,{x:"positive"});
    for(const s of ["x","|x|","sqrt(x^2)"])assert.equal(root(s),"right",s);
    assert.equal(root("-x"),"notYet");
  });
}

test("inequalities keep the sign of exact coefficients and every original restriction",()=>{
  for (const [answer,yes,no] of [
    ["πx<π",["x<1","√2x < √2","-πx > -π","π > πx"],["x≥1","πx>π","-πx < -π"]],
    ["1/x>2",["2<1/x","-1/x<-2","(1-2x)/x>0","x/x^2>2"],["1/x<2","1>2x","(-1+2x)/x>0","x/(x*x)>2+0/(x+1)"]],
    ["(x+1)/(x-1)=3",["3=(x+1)/(x-1)","(x^2-1)/(x-1)^2=3"],["x=2","(x+1)/(x-1)=2"]],
    ["x+x=2x",["2x=x+x","x=x"],["y=y","x=1","0=0","x/x=1"]],
  ]){
    const grade=s=>K.gradeTyped({answer,show_as:"math"},s,{result:{ok:true}});
    for(const s of [answer,...yes])assert.equal(grade(s),"right",answer+" from "+s);
    for(const s of no)assert.equal(grade(s),"notYet",answer+" from "+s);
  }
});

for(const checker of ["js","dsl"]){
  test(checker+" keeps the factorization field and exact common factors across serialization",()=>{
    for(const [js,dsl,answer,other,expanded,wrong] of [
      ['P("x^2-2").factored("reals")',null,"(x+√2)(x-√2)","(√2+x)(x-√2)","x²-2","(x-√2)^2"],
      ['P("x^2+4").factored("complex")',null,"(x+2i)(x-2i)","(-2i+x)(2i+x)","x²+4","(x+2)(x-2)"],
      ['P("x^4+1").factored("reals")',null,"(x^2+√2x+1)(x^2-√2x+1)","(x²-x√2+1)(1+√2x+x²)","1+x^4","(x^2+√2x+1)^2"],
      ['P("r^2+rh").mul(PI).mul(2).factored()','(P("r^2+rh")*PI*2).factored()',"2πr(r+h)","(h+r)2πr","2πhr+2πr²","πr(r+h)"],
    ]){
      for(const rule of [undefined,{kind:"factored"}]){
        const grade=key(checker,js,dsl||js,answer,rule);
        assert.equal(grade(answer),"right",answer);
        assert.equal(grade(other),"right",other);
        assert.equal(grade(expanded),"factored",expanded);
        assert.equal(grade(wrong),"notYet",wrong);
      }
    }
  });
}

test("author verification respects explicit list order even for naturally unordered extrema",()=>{
  const item={id:"order",text:{en:"Find the turning points of 2x³ − 6x + 5 in ascending order."},answer:"(1, 1), (-1, 9)",
    show_as:"math",check:'return P("2x^3-6x+5").turningPoints();'};
  const check=change=>K.checkPack({langs:["en"],problem:[{...item,...change}]})[0];
  assert.ok(check({}).ok);
  assert.equal(check({response:{kind:"list"}}).ok,false);
  assert.ok(check({response:{kind:"list"},answer:"(-1, 9), (1, 1)"}).ok);
});

for(const checker of ["js","dsl"]){
  test(checker+" separates open intervals from coordinate pairs",()=>{
    const interval=key(checker,'Interval(1,3).and(Interval(2,3))','Interval(1,3).and(Interval(2,3))',"(2, 3)");
    for(const s of ["(2,3)","2<x<3","3>x>2","{x|2<x<3}"])assert.equal(interval(s),"right",s);
    for(const s of ["[2,3]","2<x≤3","x>2","(3,2)","2, 3","{x|2<y<3}","(2,3)∪(8,5)"])assert.equal(interval(s),"notYet",s);
    const point=key(checker,'Point(1+1,3)','Point(1+1,3)',"(2, 3)");
    assert.equal(point("2<x<3"),"notYet");
  });
}

for (const checker of ["js", "dsl"]) {
  test(checker+" relation domains and ranges grade integer members as exact numbers", () => {
    const pairs='Relation([[1,3],[2,3],[1,"1/2"]])';
    for (const [name,answer,other,wrong] of [
      ["domain", "1, 2", "{2, 1.0}", "1, 2, 2"],
      ["range", "1/2, 3", "3, 0.5", "3, 2"],
    ]) {
      const expr=pairs+"."+name+"()";
      const grade=key(checker,expr,expr,answer,{kind:"set"});
      assert.equal(grade(other),"right",other);
      assert.equal(grade(wrong),"notYet",wrong);
    }
  });
}

test("a tiny nonzero analytic difference cannot pass as an exact identity", () => {
  const yes=expr=>K.runCheck("return ("+expr+')?"yes":"no";').value;
  for (const bad of [
    'sin(P("x")).mul(F(1,10).pow(50)).eq(0)',
    'sin(P("x")).mul(F(1,10).pow(50).add(1)).eq(sin(P("x")))',
    'ln(3).add(F(1,10).pow(50)).eq(ln(3))',
    'exp(P("x")).add(P("x").mul(F(1,10).pow(42))).eq(exp(P("x")))',
    'cos(P("x").sub(PI.div(2))).eq(sin(P("x")).neg())'
  ]) assert.equal(yes(bad),"no",bad);
  for (const good of [
    'sin(P("x")).eq(cos(P("x").sub(PI.div(2))))',
    'sin(P("x")).eq(cos(P("x").add(PI.mul(F(3,2)))))',
    'cos(P("x")).eq(sin(PI.div(2).sub(P("x"))))',
    'sin(P("2x")).eq(sin(P("x")).mul(cos(P("x"))).mul(2))',
    'cos(P("2x")).eq(cos(P("x")).pow(2).mul(2).sub(1))',
    'exp(P("x").div(2)).pow(2).eq(exp(P("x")))',
    'ln(PI.pow(-1)).eq(ln(PI).neg())'
  ]) assert.equal(yes(good),"yes",good);
});

for(const checker of ["js","dsl"]){
  test(checker+" proves elementary function answers with the original domains",()=>{
    const cases=[
      ['root(P("x").div(PI))','root(P("x")/PI)',String.raw`\sqrt{\frac{x}{\pi}}`,
        ["sqrt(x/pi)", "√x/√π", "(x/π)^(1/2)"],["x/pi","√(x/π)+0/x","sqrt(x)/pi","sqrt(y/π)"]],
      ['exp(P("3x")).derivative()','exp(P("3x")).derivative()','3e^{3x}',
        ["3 exp(3x)", "exp(x*3)*3", "3*exp(x)^3"],["exp(3x)","3e^3*x","3*exp(3*x)+x/10^50","3exp(x*3)*x/x"]],
      ['P("x^2").mul(sin(P("x"))).derivative()','(P("x^2")*sin(P("x"))).derivative()','2x\\sin x + x^2\\cos x',
        ["x*(2sin(x)+x*cos(x))","x*x*cos(x)+sin(x)*2x"],["x*(2sin(x)+cos(x))","2x*sin(x)+x^2*cos(x)+0/x"]],
      ['sin(P("x")).mul(P("y"))','sin(P("x"))*P("y")','y\\sin x',
        ["sin(x)y","y*sin(x)"],["sin(xy)", "sin xy","sin x y","sin(x)/y","sin(x)*y+0*ln(x)"]],
      ['asin(P("x")).derivative()','asin(P("x")).derivative()','\\frac{1}{\\sqrt{1-x^2}}',
        ["1/sqrt(1-x²)","1/√(1-x*x)"],["1/(1-x^2)", "1/√(1+x*x)", "1/sqrt(1-x^2)+0/x"]],
      ['tan(P("x"))','tan(P("x"))','\\tan x',
        ["sin(x)/cos(x)","tan(x)"],["cos(x)/sin(x)","sin(x)","tan(x)*x/x"]],
      ['ln(P("x").pow(2))','ln(P("x")^2)','\\ln(x^2)',
        ["ln(x*x)"],["ln(x)", "2ln x", "2ln(x)", "ln(x^2)+0/(x-1)"]],
      ['cos(P("x^3"))','cos(P("x^3"))','\\cos(x^3)',
        ["cos(x*x*x)", "cos(x³)"],["cos(x)^3","cos(x^3+0/x)","cos(x^3)+0ln(x)"]],
      ['sin(P("x").mul(PI).div(12))','sin(P("x")*PI/12)','\\sin(\\frac{\\pi x}{12})',
        ["cos(pi*x/12-pi/2)","sin(x*pi/12)"],["cos(pi*x/12+pi/2)","sin(pi*x/6)"]],
    ];
    for (const [js,dsl,answer,right,wrong] of cases) {
      const grade=key(checker,js,dsl,answer);
      for(const s of right) assert.equal(grade(s),"right",s+" = "+answer);
      for(const s of wrong) assert.equal(grade(s),"notYet",s+" ≠ "+answer);
    }
  });
}

for (const checker of ["js","dsl"]) {
  test(checker+" positive radical scales and exact logarithms keep signs and bases", () => {
    const eq='Equation(P("A"),P("r").pow(2).mul(PI).mul(36)).solvedFor("r")';
    const grade=key(checker,eq,eq,"r=√(A/π)/6");
    for (const s of ["r=√(A/(36π))", "r=1/6√(A/π)", "r=√(πA)/(6π)", "r=\\frac{1}{6}\\sqrt{\\frac{A}{\\pi}}"]) {
      assert.equal(grade(s),"right",s);
    }
    for (const s of ["r=-1/6√(A/π)", "r=√(A/(6π))","r=√(A/π)/36", "r=√(A/π)*A/(6A)"]) {
      assert.equal(grade(s),"notYet",s);
    }
    for (const [n,y] of [[9, "log_4(9)"],[16,"2"],[8,"3/2"]]) {
      const k='Equation(pow(4,P("x")),'+n+').solvedFor("x")';
      const log=key(checker,k,k,"x="+y);
      for(const s of ["x=ln("+n+")/ln(4)","x=log_4("+n+")"]) assert.equal(log(s),"right",s);
      for(const s of ["x=ln(4)/ln("+n+")","x=log_1("+n+")","x=log_4(-"+n+")"]) assert.equal(log(s),"notYet",s);
    }
  });
}

for (const checker of ["js", "dsl"]) {
  test(checker+" distinguishes signed unbounded limits from DNE", () => {
    for (const [side, expected, yes, no] of [
      ['"right"', "\\infty", ["∞", "infinity", "+∞", "\\infty"], ["-infinity", "DNE", "1", "∞+1"]],
      ['"left"', "-\\infty", ["-∞", "−infinity", "-\\infty"], ["∞", "DNE", "0"]],
      [null, "does not exist", ["does not exist", "DNE", "no existe"], ["∞", "-infinity", "0"]],
    ]) {
      const js='limit(P(1).div(P("x")),0'+(side?','+side:'')+')';
      const grade=key(checker, js, js, expected);
      for (const text of yes) assert.equal(grade(text), "right", text + " = " + expected);
      for (const text of no) assert.equal(grade(text), "notYet", text + " ≠ " + expected);
    }
  });

  test(checker+" reads the constant separately from the trigonometric argument", () => {
    const expr='cos(P("x")).integral()';
    const grade=key(checker,expr,expr,"\\sin x + C");
    for (const text of ["sin(x)+C","C + sin x","K + sin(x)","sin(x) + 2 + C","sin x−1 + k"]) {
      assert.equal(grade(text),"right",text);
    }
    for (const text of ["sin(x)","sin(x)+2","sin(x)+x+C","sin(x)+0/x+C","sin(2x)+C","sin(x)+K+C","C"]) {
      assert.equal(grade(text),"notYet",text);
    }
  });
}

for (const checker of ["js", "dsl"]) {
  test(checker+" preserves log restrictions and permits positive scalar factors",()=>{
    const grade=key(checker,'ln(P("x"))','ln(P("x"))',"\\ln x");
    for(const s of ["ln(x) + x/x - 1","ln(6x) - ln(6)","ln(x/3)+ln(3)","ln(x*e)-1"]) assert.equal(grade(s),"right",s);
    for(const s of ["ln(-x)","ln(x^2)/2","ln(x)+1/(x-1)-1/(x-1)","ln(x*x/x)+ln(x-1)-ln(x-1)"]) assert.equal(grade(s),"notYet",s);
  });
}

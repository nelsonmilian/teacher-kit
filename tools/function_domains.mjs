// Each witness compares the original expression and the printed JS
// simplification over unrestricted real inputs. A positive-letter convention
// or a common-domain identity can give a different answer to this question.
// The audit checks both expressions, their key and the stated values at run time.
// Columns are the original DSL body, a DSL reading of the JS key, the input,
// the original value and the simplified value. null denotes an excluded input.
export const witnesses = new Map([
  ["sin(x).mul(cot(x))", "cos(x)", "0", null, "1"],
  ["tan(x).mul(cos(x))", "sin(x)", "PI/2", null, "1"],
  ["P(1).sub(cos(x).pow(2)).div(sin(x))", "sin(x)", "0", null, "0"],
  ["sec(x).pow(2).sub(tan(x).pow(2))", "1", "PI/2", null, "1"],
  ["root(x.pow(5).mul(y.pow(2)).mul(18))", "3*x^2*y*root(2*x)", 'record("x",2,"y",-1)', "24", "-24"],
  ["root(x).div(root(x.add(1)))", "root(x.div(x+1))", "-2", null, "√2"],
  ["root(x.mul(3)).mul(root(x.mul(12)))", "6*x", "-1", null, "-6"],
  ["x.div(root(x))", "root(x)", "0", null, "0"],
  ["root(x.add(1)).pow(2)", "x+1", "-2", null, "-1"],
  ["root(x).add(1).mul(root(x).sub(1))", "x-1", "-1", null, "-2"],
  ["root(x.pow(2))", "x", "-1", "1", "-1"],
  ["ln(x.pow(2).mul(y))", "2*ln(x)+ln(y)", 'record("x",-1,"y",1)', "0", null],
  ['Equation(P("A"),P("P").mul(exp(r.mul(t)))).solvedFor("t")',
    'Equation(t,(ln(P("A"))-ln(P("P")))/r)', 'record("A",-2,"P",-2,"r",1)', "0", null],
  ["x.mul(pow(x,n))", "x^(n+1)", 'record("x",0,"n",0)', null, "0"],
  ["x.pow(F(1,2)).mul(x.pow(F(3,2)))", "x^2", "-1", null, "1"],
  ["x.pow(F(5,2)).div(x.pow(F(1,2)))", "x^2", "0", null, "0"],
].map(([body, simplified, input, left, right]) => [body,{simplified,input,left,right}]));


import json, os, time, threading, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

import sys
AUTH = os.path.expanduser("~/.pi/agent/auth.json")
KEY = (json.load(open(AUTH))["openrouter"]["key"] if os.path.exists(AUTH) else None) or os.environ.get("OPENROUTER_API_KEY", "")
URL = "https://openrouter.ai/api/v1/decisions"
problems = json.load(open(sys.argv[1]))
out_path = sys.argv[2]
done = set()
if os.path.exists(out_path):
    for line in open(out_path):
        try: done.add(json.loads(line)['problem_id'])
        except Exception: pass
todo = [p for p in problems if p['problem_id'] not in done]
print('todo', len(todo), 'done', len(done), flush=True)
lock = threading.Lock()
body_q = {
  "band": {"type":"choice","instructions":"Which school grade band does this math problem belong to, judged by the mathematics it uses?",
    "criteria":{
      "K-2":"Kindergarten through grade 2: counting, simple arithmetic, shapes.",
      "3-5":"Grades 3 to 5: fractions, decimals, basic geometry, multi-step arithmetic.",
      "6-8":"Grades 6 to 8: ratios, proportions, pre-algebra, linear equations, basic geometry.",
      "9-12":"Grades 9 to 12: algebra 2, functions, trigonometry, calculus, probability, advanced geometry.",
      "above-12":"Competition or post-secondary mathematics beyond the K-12 curriculum."}},
  "exact_computation":{"type":"noul","instructions":"Can this problem be solved by exact symbolic computation (arithmetic, polynomial algebra, equation solving) without a proof or case analysis?"}
}
def ask(p):
    body = {"model":"subquadratic/subq-snap-1.3","state":"Problem: " + p['problem'], "questions": body_q}
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), headers={"Authorization":f"Bearer {KEY}","Content-Type":"application/json"})
    last = None
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                ans = json.load(r)
            a = ans['answers']
            return {
                'problem_id': p['problem_id'],
                'band': a['band']['choice'],
                'band_probs': a['band']['probabilities'],
                'band_confidence': a['band'].get('confidence'),
                'exact_computation': a['exact_computation']['noul'],
                'usage': ans.get('usage', {}),
            }
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code}: {e.read().decode()[:300]}"
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(2 ** attempt); continue
            break
        except Exception as e:
            last = repr(e); time.sleep(2 ** attempt)
    return {'problem_id': p['problem_id'], 'error': last}
n = 0
with ThreadPoolExecutor(max_workers=8) as ex, open(out_path, 'a') as f:
    for res in ex.map(ask, todo):
        with lock:
            f.write(json.dumps(res) + '\n'); f.flush()
            n += 1
            if n % 100 == 0: print('done', n, flush=True)
print('finished', n)

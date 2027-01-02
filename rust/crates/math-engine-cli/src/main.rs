#![forbid(unsafe_code)]

use std::env;
use std::fs;
use std::io::{self, Read};
use std::process;

use math_engine_grader::{EndpointRequest, GradeRequest};
use math_engine_schema::Pack;

fn usage() -> ! {
    eprintln!(
        "usage:\n  math-engine validate <pack.json> [...]\n  math-engine pack <pack.json>\n  math-engine eval <expr>\n  math-engine math <expr>\n  math-engine chain <start> <step> [...]\n  math-engine plot <request.json|->\n  math-engine grade <request.json|->\n  math-engine endpoint <request.json|->\n\n\
         A pack is read as JSON, as `python3 src/pack_file.py --json pack.toml` writes it."
    );
    process::exit(2);
}

fn read_input(arg: &str) -> Result<String, String> {
    if arg == "-" {
        let mut buf = String::new();
        io::stdin()
            .read_to_string(&mut buf)
            .map_err(|e| e.to_string())?;
        Ok(buf)
    } else {
        fs::read_to_string(arg).map_err(|e| e.to_string())
    }
}

/// A pack's JSON, as `src/pack_file.py --json` or `src/lesson_plan.py --json` writes it (any version of it); a
/// plan's lines come with it, to be checked beside its quick check.
fn read(path: &str) -> Result<(Pack, Option<serde_json::Value>), String> {
    let src = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let json = serde_json::from_str(&src).map_err(|e| format!("JSON error: {e}"))?;
    Pack::from_cli_json(json).map_err(|e| format!("Pack JSON schema error: {e}"))
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.len() < 2 {
        usage();
    }
    match args[0].as_str() {
        "validate" => {
            let mut failed = 0usize;
            for path in &args[1..] {
                match read(path).map(|(pack, _)| math_engine_schema::validate_pack_schema(&pack)) {
                    Ok(errs) if errs.is_empty() => println!("ok  {path}"),
                    Ok(errs) => {
                        failed += 1;
                        eprintln!("ERR {path}: {}", errs.join("; "));
                    }
                    Err(e) => {
                        failed += 1;
                        eprintln!("ERR {path}: {e}");
                    }
                }
            }
            if failed > 0 {
                process::exit(1);
            }
        }
        "pack" => {
            let (pack, lines) = read(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let report = math_engine_schema::check_pack_with(&pack, lines.as_ref());
            println!("{}", serde_json::to_string_pretty(&report).unwrap());
            if !report.ok {
                process::exit(1);
            }
        }
        "eval" => {
            let out = math_engine_dsl::run(&args[1], None, None).unwrap_or_else(|e| {
                eprintln!("error: {e}");
                process::exit(1);
            });
            println!("{}", serde_json::to_string_pretty(&out).unwrap());
        }
        "math" if args.len() == 2 => {
            let value = math_engine_dsl::natural::evaluate(&args[1]).unwrap_or_else(|e| {
                eprintln!("error: {e}");
                process::exit(1);
            });
            println!("{}", serde_json::to_string_pretty(&value).unwrap());
        }
        "chain" => {
            let report = math_engine_dsl::natural::check_chain(&args[1], &args[2..]);
            println!("{}", serde_json::to_string_pretty(&report).unwrap());
            if !report.ok {
                process::exit(1);
            }
        }
        "plot" => {
            use math_engine_core::expression::plot::{handle, PlotRequest, PlotResponse};
            let src = read_input(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let resp = match serde_json::from_str::<PlotRequest>(&src) {
                Ok(req) => handle(req),
                Err(e) => PlotResponse::Err { ok: false, error: format!("JSON error: {e}") },
            };
            println!("{}", serde_json::to_string(&resp).unwrap());
        }
        "grade" => {
            let src = read_input(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let req: GradeRequest = serde_json::from_str(&src).unwrap_or_else(|e| {
                eprintln!("JSON error: {e}");
                process::exit(1);
            });
            let resp = math_engine_grader::grade_typed(&req);
            println!("{}", serde_json::to_string(&resp).unwrap());
        }
        "endpoint" => {
            let src = read_input(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let req: EndpointRequest = serde_json::from_str(&src).unwrap_or_else(|e| {
                eprintln!("JSON error: {e}");
                process::exit(1);
            });
            let resp = math_engine_grader::read_endpoint(&req);
            println!("{}", serde_json::to_string(&resp).unwrap());
        }
        _ => usage(),
    }
}

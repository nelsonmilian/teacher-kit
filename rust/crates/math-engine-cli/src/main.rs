#![forbid(unsafe_code)]

use std::env;
use std::fs;
use std::process;

fn usage() -> ! {
    eprintln!(
        "usage:\n  math-engine validate <pack.toml> [...]\n  math-engine pack <pack.toml>\n  math-engine plan <plan.toml>\n  math-engine eval <expr>"
    );
    process::exit(2);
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
                let src = fs::read_to_string(path).unwrap_or_else(|e| {
                    eprintln!("{path}: {e}");
                    process::exit(1);
                });
                match math_engine_schema::from_toml::<math_engine_schema::Pack>(&src, "TOML") {
                    Ok(pack) => {
                        let errs = math_engine_schema::validate_pack_schema(&pack);
                        if errs.is_empty() {
                            println!("ok  {path}");
                        } else {
                            failed += 1;
                            eprintln!("ERR {path}: {}", errs.join("; "));
                        }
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
            let src = fs::read_to_string(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let report = math_engine_schema::check_pack_toml(&src);
            println!("{}", serde_json::to_string_pretty(&report).unwrap());
            if !report.ok {
                process::exit(1);
            }
        }
        "plan" => {
            let src = fs::read_to_string(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let report = math_engine_schema::check_plan_toml(&src);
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
        _ => usage(),
    }
}

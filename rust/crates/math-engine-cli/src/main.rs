#![forbid(unsafe_code)]

use std::env;
use std::fs;
use std::process;

use math_engine_schema::Pack;

fn usage() -> ! {
    eprintln!(
        "usage:\n  math-engine validate <pack.json> [...]\n  math-engine pack <pack.json>\n  math-engine eval <expr>\n\n\
         A pack is read as JSON, as `python3 src/pack_file.py --json pack.toml` writes it."
    );
    process::exit(2);
}

/// A pack's JSON, as `src/pack_file.py --json` writes it.
fn read(path: &str) -> Result<Pack, String> {
    let src = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let json = serde_json::from_str(&src).map_err(|e| format!("JSON error: {e}"))?;
    Pack::from_loaded_json(json).map_err(|e| format!("Pack JSON schema error: {e}"))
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
                match read(path).map(|pack| math_engine_schema::validate_pack_schema(&pack)) {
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
            let pack = read(&args[1]).unwrap_or_else(|e| {
                eprintln!("{}: {e}", args[1]);
                process::exit(1);
            });
            let report = math_engine_schema::check_pack(&pack);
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

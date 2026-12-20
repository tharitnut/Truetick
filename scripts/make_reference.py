"""Generate independent reference values for technical indicators using pandas.

Run with:
    python scripts/make_reference.py
"""

import json
import math
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd


def build_synthetic_candles(days: int = 300) -> list[dict]:
    candles = []
    start = date(2025, 10, 1)
    price = 150.0
    cur = start
    idx = 0
    while len(candles) < days:
        if cur.weekday() < 5:
            # Deterministic smooth wave + slight upward drift
            ret = 0.0008 + 0.012 * math.sin(idx * 0.17) + 0.005 * math.cos(idx * 0.07)
            open_p = price
            close_p = round(open_p * (1.0 + ret), 4)
            high_p = round(max(open_p, close_p) * 1.008, 4)
            low_p = round(min(open_p, close_p) * 0.992, 4)
            volume = int(2_000_000 + 800_000 * abs(math.sin(idx * 0.23)))
            candles.append(
                {
                    "date": cur.isoformat(),
                    "open": f"{open_p:.4f}",
                    "high": f"{high_p:.4f}",
                    "low": f"{low_p:.4f}",
                    "close": f"{close_p:.4f}",
                    "volume": volume,
                }
            )
            price = close_p
            idx += 1
        cur += timedelta(days=1)
    return candles


def wilder_rsi(series: pd.Series, period: int = 14) -> float:
    delta = series.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    avg_gain = gain.iloc[1 : period + 1].mean()
    avg_loss = loss.iloc[1 : period + 1].mean()
    for val_g, val_l in zip(gain.iloc[period + 1 :], loss.iloc[period + 1 :]):
        avg_gain = (avg_gain * (period - 1) + val_g) / period
        avg_loss = (avg_loss * (period - 1) + val_l) / period
    if avg_gain == 0 and avg_loss == 0:
        return 50.0
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return float(100.0 - 100.0 / (1.0 + rs))


def main() -> None:
    candles = build_synthetic_candles(300)
    df = pd.DataFrame(candles)
    closes = df["close"].astype(float)
    highs = df["high"].astype(float)
    lows = df["low"].astype(float)
    volumes = df["volume"].astype(float)

    log_ret = np.log(closes / closes.shift(1)).dropna()
    vol30 = float(log_ret.tail(30).std(ddof=1) * math.sqrt(252) * 100.0)

    w252_high = float(highs.tail(252).max())
    w252_low = float(lows.tail(252).min())
    last_close = float(closes.iloc[-1])

    ref = {
        "candles": candles,
        "expected": {
            "asOf": candles[-1]["date"],
            "latestClose": last_close,
            "sma20": float(closes.tail(20).mean()),
            "sma50": float(closes.tail(50).mean()),
            "sma200": float(closes.tail(200).mean()),
            "ema12": float(closes.ewm(span=12, adjust=False).mean().iloc[-1]),
            "ema26": float(closes.ewm(span=26, adjust=False).mean().iloc[-1]),
            "rsi14": wilder_rsi(closes, 14),
            "range52w": {
                "low": w252_low,
                "high": w252_high,
                "positionPct": float(((last_close - w252_low) / (w252_high - w252_low)) * 100.0),
            },
            "volatility30d": vol30,
            "volumeRatio20d": float(volumes.iloc[-1] / volumes.tail(20).mean()),
            "returns": {
                "w1": float(((last_close - float(closes.iloc[-6])) / float(closes.iloc[-6])) * 100.0),
                "m1": float(((last_close - float(closes.iloc[-22])) / float(closes.iloc[-22])) * 100.0),
                "m3": float(((last_close - float(closes.iloc[-64])) / float(closes.iloc[-64])) * 100.0),
            },
        },
    }

    out_path = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "indicators-reference.json"
    out_path.write_text(json.dumps(ref, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_path} ({len(candles)} candles)")


if __name__ == "__main__":
    main()

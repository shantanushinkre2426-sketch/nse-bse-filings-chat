/**
 * Analytics.
 *
 * A direct port of the web terminal's engine: the same transforms, the same
 * percentile and z-score definitions, and the same traffic-light rules, so a
 * number reads identically in both places.
 *
 * Everything here is pure — it takes `{date, value}` arrays sorted ascending
 * and returns plain objects.
 */

function mean(values) {
  if (!values.length) return NaN;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) sum += values[i];
  return sum / values.length;
}

/** Sample standard deviation (n − 1), the convention for a finite history. */
function stdev(values) {
  const n = values.length;
  if (n < 2) return NaN;
  const mu = mean(values);
  let acc = 0;
  for (let i = 0; i < n; i += 1) acc += Math.pow(values[i] - mu, 2);
  return Math.sqrt(acc / (n - 1));
}

/**
 * Where the latest reading sits within its own history, 0–100.
 * Ties get half credit, so a series pinned at its record high reads just under
 * 100 rather than exactly 100.
 */
function percentileRank(values, target) {
  if (!values.length) return NaN;
  let below = 0;
  let equal = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (values[i] < target) below += 1;
    else if (values[i] === target) equal += 1;
  }
  return ((below + 0.5 * equal) / values.length) * 100;
}

function zScore(values, target) {
  const sd = stdev(values);
  if (!isFinite(sd) || sd === 0) return 0;
  return (target - mean(values)) / sd;
}

/**
 * Year-on-year percentage change.
 *
 * The lag comes from the publication frequency, so a monthly index compares
 * against twelve prints back and a daily series against roughly 252.
 */
function toYearOnYear(points, freq) {
  const lag = Math.max(1, Math.round(PERIODS_PER_YEAR[freq] || 12));
  const out = [];

  for (let i = lag; i < points.length; i += 1) {
    const previous = points[i - lag].value;
    if (previous === 0) continue;
    out.push({
      date: points[i].date,
      value: ((points[i].value - previous) / Math.abs(previous)) * 100,
    });
  }
  return out;
}

/** True when the unit is already a rate, so percentage changes of it are meaningless. */
function isRateUnit(unit) {
  return unit === '%';
}

/**
 * Summary statistics for one series.
 *
 * The 52-week range is a genuine 365-day window rather than "the last N
 * observations" — for an irregular series such as the repo rate the latter
 * reaches back years and reports a low the market has not seen since 2020.
 */
function summarise(points, indicator) {
  const empty = {
    latest: null, latestDate: null, previous: null,
    change: null, changePercent: null,
    yoyChange: null, yoyPercent: null,
    high52: null, low52: null, rangePosition: null,
    percentile: null, zScore: null, mean: null, stdev: null,
    observations: 0, direction: 'flat',
  };
  if (!points || !points.length) return empty;

  const latest = points[points.length - 1];
  const previous = points.length > 1 ? points[points.length - 2] : null;

  const values = [];
  for (let i = 0; i < points.length; i += 1) values.push(points[i].value);

  const change = previous ? latest.value - previous.value : null;
  const changePercent =
    previous && previous.value !== 0 ? (change / Math.abs(previous.value)) * 100 : null;

  const yearLag = Math.max(1, Math.round(PERIODS_PER_YEAR[indicator.freq] || 12));
  const yearAgo = points.length > yearLag ? points[points.length - 1 - yearLag] : null;
  const yoyChange = yearAgo ? latest.value - yearAgo.value : null;
  const yoyPercent =
    yearAgo && yearAgo.value !== 0 ? (yoyChange / Math.abs(yearAgo.value)) * 100 : null;

  // Trailing 365 calendar days.
  const cutoff = isoDate(new Date(new Date(latest.date + 'T00:00:00Z').getTime() - 365 * 86400000));
  const trailing = [];
  for (let i = 0; i < points.length; i += 1) {
    if (points[i].date >= cutoff) trailing.push(points[i].value);
  }
  const window = trailing.length > 1 ? trailing : values.slice(-2);

  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < window.length; i += 1) {
    if (window[i] < low) low = window[i];
    if (window[i] > high) high = window[i];
  }

  const rangePosition =
    isFinite(low) && isFinite(high) && high !== low
      ? ((latest.value - low) / (high - low)) * 100
      : null;

  return {
    latest: latest.value,
    latestDate: latest.date,
    previous: previous ? previous.value : null,
    change: change,
    changePercent: changePercent,
    yoyChange: yoyChange,
    yoyPercent: yoyPercent,
    high52: isFinite(high) ? high : null,
    low52: isFinite(low) ? low : null,
    rangePosition: rangePosition,
    percentile: percentileRank(values, latest.value),
    zScore: zScore(values, latest.value),
    mean: mean(values),
    stdev: stdev(values),
    observations: points.length,
    direction: change === null || change === 0 ? 'flat' : change > 0 ? 'up' : 'down',
  };
}

/**
 * Traffic-light evaluation.
 *
 * Explicit thresholds win when the catalogue sets them; otherwise the reading
 * is scored against its own distribution — beyond one standard deviation in the
 * unfavourable direction is amber, beyond two is red. A neutral-polarity series
 * with no thresholds stays grey, because there is no defensible "good"
 * direction for it without a house view.
 */
function evaluateStatus(stats, indicator) {
  if (stats.latest === null) return { status: 'grey', reason: 'No observations available.' };

  const value = stats.latest;
  const green = indicator.green;
  const amber = indicator.amber;

  if (green !== null && green !== undefined && amber !== null && amber !== undefined) {
    if (indicator.polarity === POLARITY.LOWER_IS_BETTER) {
      if (value <= green) return { status: 'green', reason: 'At or below the ' + green + ' comfort threshold.' };
      if (value <= amber) return { status: 'amber', reason: 'Above ' + green + ' but inside the ' + amber + ' ceiling.' };
      return { status: 'red', reason: 'Above the ' + amber + ' tolerance ceiling.' };
    }
    if (indicator.polarity === POLARITY.HIGHER_IS_BETTER) {
      if (value >= green) return { status: 'green', reason: 'At or above the ' + green + ' comfort threshold.' };
      if (value >= amber) return { status: 'amber', reason: 'Below ' + green + ' but holding above the ' + amber + ' floor.' };
      return { status: 'red', reason: 'Below the ' + amber + ' floor.' };
    }
    const lower = Math.min(green, amber);
    const upper = Math.max(green, amber);
    if (value >= lower && value <= upper) {
      return { status: 'green', reason: 'Inside the ' + lower + '–' + upper + ' corridor.' };
    }
    return { status: 'amber', reason: 'Outside the ' + lower + '–' + upper + ' corridor.' };
  }

  if (indicator.polarity === POLARITY.NEUTRAL) {
    return { status: 'grey', reason: 'Directional judgement not applicable to this series.' };
  }

  const z = stats.zScore;
  if (z === null || !isFinite(z) || stats.observations < 12) {
    return { status: 'grey', reason: 'Not enough history to score this reading.' };
  }

  // Signed so positive always means "worse".
  const adverse = indicator.polarity === POLARITY.LOWER_IS_BETTER ? z : -z;
  const magnitude = Math.abs(z).toFixed(1) + 'σ from its own mean';

  if (adverse >= 2) return { status: 'red', reason: 'Unfavourable extreme — ' + magnitude + '.' };
  if (adverse >= 1) return { status: 'amber', reason: 'Drifting unfavourably — ' + magnitude + '.' };
  if (adverse <= -1) return { status: 'green', reason: 'Favourable versus history — ' + magnitude + '.' };
  return { status: 'green', reason: 'Close to its historical norm — ' + magnitude + '.' };
}

/**
 * Is a move in the favourable direction?
 * Used to colour the change column: falling inflation is green, falling GDP red.
 */
function isFavourableMove(change, polarity) {
  if (change === null || change === 0) return null;
  if (polarity === POLARITY.LOWER_IS_BETTER) return change < 0;
  if (polarity === POLARITY.HIGHER_IS_BETTER) return change > 0;
  return change > 0;
}

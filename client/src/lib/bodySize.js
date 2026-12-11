// Height and weight for My Model. Older profiles only have a build and a short/average/tall height; these helpers
// turn either into centimetres and kilograms so the customizer, the 3D body and labels agree.

export const DEFAULT_HEIGHT = { male: 176, female: 163, other: 176 };
export const HEIGHT_RANGE = [140, 210];
export const WEIGHT_RANGE = [38, 160];

// The BMI each build usually has; the 3D body treats weight above or below this as more or less body fat.
const BUILD_BMI = { slim: 19.5, regular: 22.5, athletic: 24.5, broad: 26.5, curvy: 25, plus: 31 };
export const buildBmi = (build, gender) => (BUILD_BMI[build] || BUILD_BMI.regular) - (gender === "female" ? 1 : 0);

const bodyGender = (g) => (g === "female" ? "female" : g === "other" ? "other" : "male");

export const heightOf = (av = {}, gender) =>
  Number(av.heightCm) || Math.round(DEFAULT_HEIGHT[bodyGender(gender)] * ({ short: 0.95, tall: 1.05 }[av.height] || 1));

export const weightFor = (heightCm, build, gender) => Math.round(buildBmi(build || "regular", gender) * (heightCm / 100) ** 2);
export const weightOf = (av = {}, gender) => Number(av.weightKg) || weightFor(heightOf(av, gender), av.build, gender);

export const heightBand = (cm, gender) => {
  const d = DEFAULT_HEIGHT[bodyGender(gender)];
  return cm < d - 6 ? "short" : cm > d + 6 ? "tall" : "average";
};

export const feetInches = (cm) => {
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
};
export const pounds = (kg) => Math.round(kg * 2.2046);

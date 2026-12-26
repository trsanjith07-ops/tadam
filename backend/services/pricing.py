"""Prices in paise, whole numbers. Always calculated on the server."""


def zone_paise(from_city: str, from_region: str, to_city: str, to_region: str) -> int:
    if from_city == to_city:
        return 0
    return 2000 if from_region == to_region else 4500


def price_parts(base: int, per_500g: int, weight_g: int, zone: int) -> dict:
    extra_steps = max(0, -(-weight_g // 500) - 1)
    weight = extra_steps * per_500g
    return {"base_paise": base, "weight_paise": weight, "distance_paise": zone, "total_paise": base + weight + zone}

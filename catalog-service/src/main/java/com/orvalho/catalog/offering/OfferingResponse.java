package com.orvalho.catalog.offering;

import java.math.BigDecimal;
import java.time.Instant;

public record OfferingResponse(
        Long id,
        String name,
        String description,
        int durationMinutes,
        BigDecimal price,
        boolean active,
        Instant createdAt,
        Instant updatedAt) {

    public static OfferingResponse from(Offering offering) {
        return new OfferingResponse(
                offering.getId(),
                offering.getName(),
                offering.getDescription(),
                offering.getDurationMinutes(),
                offering.getPrice(),
                offering.isActive(),
                offering.getCreatedAt(),
                offering.getUpdatedAt());
    }
}

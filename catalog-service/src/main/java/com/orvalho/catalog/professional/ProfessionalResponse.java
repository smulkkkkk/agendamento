package com.orvalho.catalog.professional;

import java.time.Instant;

public record ProfessionalResponse(
        Long id,
        String name,
        String email,
        String phone,
        String specialty,
        boolean active,
        Instant createdAt,
        Instant updatedAt) {

    public static ProfessionalResponse from(Professional professional) {
        return new ProfessionalResponse(
                professional.getId(),
                professional.getName(),
                professional.getEmail(),
                professional.getPhone(),
                professional.getSpecialty(),
                professional.isActive(),
                professional.getCreatedAt(),
                professional.getUpdatedAt());
    }
}

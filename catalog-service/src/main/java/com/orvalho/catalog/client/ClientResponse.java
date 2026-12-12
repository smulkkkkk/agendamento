package com.orvalho.catalog.client;

import java.time.Instant;
import java.time.LocalDate;

public record ClientResponse(
        Long id,
        String name,
        String email,
        String phone,
        String document,
        LocalDate birthDate,
        String notes,
        Instant createdAt,
        Instant updatedAt) {

    public static ClientResponse from(Client client) {
        return new ClientResponse(
                client.getId(),
                client.getName(),
                client.getEmail(),
                client.getPhone(),
                client.getDocument(),
                client.getBirthDate(),
                client.getNotes(),
                client.getCreatedAt(),
                client.getUpdatedAt());
    }
}

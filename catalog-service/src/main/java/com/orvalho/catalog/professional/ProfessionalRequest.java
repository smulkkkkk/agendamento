package com.orvalho.catalog.professional;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ProfessionalRequest(
        @NotBlank(message = "Nome e obrigatorio")
        @Size(min = 3, max = 120, message = "Nome deve ter entre 3 e 120 caracteres")
        String name,

        @NotBlank(message = "E-mail e obrigatorio")
        @Email(message = "E-mail invalido")
        @Size(max = 160, message = "E-mail deve ter no maximo 160 caracteres")
        String email,

        @NotBlank(message = "Telefone e obrigatorio")
        @Pattern(regexp = "^\\(?\\d{2}\\)?\\s?9?\\d{4}-?\\d{4}$", message = "Telefone invalido")
        String phone,

        @NotBlank(message = "Especialidade e obrigatoria")
        @Size(max = 80, message = "Especialidade deve ter no maximo 80 caracteres")
        String specialty,

        @NotNull(message = "Status e obrigatorio")
        Boolean active) {
}

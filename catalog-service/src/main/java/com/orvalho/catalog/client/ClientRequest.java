package com.orvalho.catalog.client;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record ClientRequest(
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

        @Pattern(regexp = "^$|^\\d{3}\\.?\\d{3}\\.?\\d{3}-?\\d{2}$", message = "CPF invalido")
        String document,

        @Past(message = "Data de nascimento deve estar no passado")
        LocalDate birthDate,

        @Size(max = 500, message = "Observacoes devem ter no maximo 500 caracteres")
        String notes) {
}

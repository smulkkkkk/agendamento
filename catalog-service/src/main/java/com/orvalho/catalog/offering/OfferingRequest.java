package com.orvalho.catalog.offering;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record OfferingRequest(
        @NotBlank(message = "Nome e obrigatorio")
        @Size(min = 3, max = 100, message = "Nome deve ter entre 3 e 100 caracteres")
        String name,

        @Size(max = 500, message = "Descricao deve ter no maximo 500 caracteres")
        String description,

        @NotNull(message = "Duracao e obrigatoria")
        @Min(value = 15, message = "Duracao minima de 15 minutos")
        @Max(value = 480, message = "Duracao maxima de 480 minutos")
        Integer durationMinutes,

        @NotNull(message = "Preco e obrigatorio")
        @DecimalMin(value = "0.00", message = "Preco nao pode ser negativo")
        @DecimalMax(value = "99999.99", message = "Preco acima do limite")
        @Digits(integer = 5, fraction = 2, message = "Preco deve ter no maximo 2 casas decimais")
        BigDecimal price,

        @NotNull(message = "Status e obrigatorio")
        Boolean active) {
}

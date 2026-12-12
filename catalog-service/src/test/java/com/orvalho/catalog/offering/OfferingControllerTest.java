package com.orvalho.catalog.offering;

import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class OfferingControllerTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private OfferingRepository repository;

    @BeforeEach
    void cleanDatabase() {
        repository.deleteAll();
    }

    @Test
    void createsOfferingAndFiltersByActive() throws Exception {
        mvc.perform(post("/api/services").contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Corte", 30, "50.00", true)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.durationMinutes", is(30)));
        mvc.perform(post("/api/services").contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Pintura", 120, "200.00", false)))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/services").param("active", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].name", is("Corte")));
    }

    @Test
    void rejectsInvalidDuration() throws Exception {
        mvc.perform(post("/api/services").contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Corte", 5, "50.00", true)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.durationMinutes").exists());
    }

    @Test
    void returnsNotFoundForUnknownOffering() throws Exception {
        mvc.perform(get("/api/services/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)));
    }

    private String payload(String name, int duration, String price, boolean active) {
        return """
                {"name":"%s","description":"Teste","durationMinutes":%d,"price":%s,"active":%s}
                """.formatted(name, duration, price, active);
    }
}

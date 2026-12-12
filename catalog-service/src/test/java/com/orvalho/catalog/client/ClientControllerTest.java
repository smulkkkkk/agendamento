package com.orvalho.catalog.client;

import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class ClientControllerTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private ClientRepository repository;

    @BeforeEach
    void cleanDatabase() {
        repository.deleteAll();
    }

    @Test
    void createsAndReadsClient() throws Exception {
        String body = mvc.perform(post("/api/clients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Joana Prado", "JOANA@email.com", "12345678909")))
                .andExpect(status().isCreated())
                .andExpect(header().exists("Location"))
                .andExpect(jsonPath("$.email", is("joana@email.com")))
                .andExpect(jsonPath("$.document", is("123.456.789-09")))
                .andReturn().getResponse().getContentAsString();

        JsonNode created = mapper.readTree(body);
        mvc.perform(get("/api/clients/" + created.get("id").asLong()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name", is("Joana Prado")));
    }

    @Test
    void rejectsInvalidPayload() throws Exception {
        mvc.perform(post("/api/clients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"A\",\"email\":\"invalido\",\"phone\":\"123\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.name").exists())
                .andExpect(jsonPath("$.fields.email").exists())
                .andExpect(jsonPath("$.fields.phone").exists());
    }

    @Test
    void rejectsDuplicatedEmail() throws Exception {
        mvc.perform(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Joana Prado", "joana@email.com", null)))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Outra Joana", "joana@email.com", null)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.fields.email").exists());
    }

    @Test
    void updatesAndDeletesClient() throws Exception {
        String body = mvc.perform(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Joana Prado", "joana@email.com", null)))
                .andReturn().getResponse().getContentAsString();
        long id = mapper.readTree(body).get("id").asLong();

        mvc.perform(put("/api/clients/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(payload("Joana Prado Silva", "joana@email.com", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name", is("Joana Prado Silva")));

        mvc.perform(delete("/api/clients/" + id)).andExpect(status().isNoContent());
        mvc.perform(get("/api/clients/" + id)).andExpect(status().isNotFound());
    }

    @Test
    void searchesClientsWithPagination() throws Exception {
        mvc.perform(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                .content(payload("Joana Prado", "joana@email.com", null)));
        mvc.perform(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                .content(payload("Pedro Alves", "pedro@email.com", null)));

        mvc.perform(get("/api/clients").param("search", "pedro"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].name", is("Pedro Alves")));
    }

    private String payload(String name, String email, String document) {
        String documentJson = document == null ? "null" : "\"" + document + "\"";
        return """
                {"name":"%s","email":"%s","phone":"(11) 98888-7777","document":%s}
                """.formatted(name, email, documentJson);
    }
}

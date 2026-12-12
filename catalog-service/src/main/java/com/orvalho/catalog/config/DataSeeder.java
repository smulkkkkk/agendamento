package com.orvalho.catalog.config;

import com.orvalho.catalog.client.Client;
import com.orvalho.catalog.client.ClientRepository;
import com.orvalho.catalog.offering.Offering;
import com.orvalho.catalog.offering.OfferingRepository;
import com.orvalho.catalog.professional.Professional;
import com.orvalho.catalog.professional.ProfessionalRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true")
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final ClientRepository clients;
    private final ProfessionalRepository professionals;
    private final OfferingRepository offerings;

    public DataSeeder(ClientRepository clients, ProfessionalRepository professionals, OfferingRepository offerings) {
        this.clients = clients;
        this.professionals = professionals;
        this.offerings = offerings;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (clients.count() > 0 || professionals.count() > 0 || offerings.count() > 0) {
            return;
        }
        client("Mariana Costa", "mariana.costa@email.com", "(11) 98765-4321", "123.456.789-09", LocalDate.of(1992, 3, 14));
        client("Rafael Almeida", "rafael.almeida@email.com", "(11) 97654-3210", "987.654.321-00", LocalDate.of(1988, 7, 2));
        client("Beatriz Santos", "beatriz.santos@email.com", "(21) 99876-5432", null, LocalDate.of(1995, 11, 23));
        client("Lucas Ferreira", "lucas.ferreira@email.com", "(31) 98123-4567", "111.222.333-96", null);
        client("Camila Rocha", "camila.rocha@email.com", "(41) 99234-5678", null, LocalDate.of(2000, 1, 9));
        client("Thiago Martins", "thiago.martins@email.com", "(51) 98345-6789", null, LocalDate.of(1990, 5, 30));

        professional("Ana Ribeiro", "ana.ribeiro@orvalho.com.br", "(11) 91234-5678", "Cabeleireira");
        professional("Bruno Lima", "bruno.lima@orvalho.com.br", "(11) 92345-6789", "Barbeiro");
        professional("Carla Mendes", "carla.mendes@orvalho.com.br", "(11) 93456-7890", "Esteticista");
        professional("Diego Souza", "diego.souza@orvalho.com.br", "(11) 94567-8901", "Massoterapeuta");

        offering("Corte feminino", "Corte com lavagem e finalizacao", 60, "120.00");
        offering("Corte masculino", "Corte tradicional ou degrade", 30, "60.00");
        offering("Barba completa", "Barba com toalha quente e acabamento", 30, "45.00");
        offering("Limpeza de pele", "Limpeza profunda com extracao e hidratacao", 90, "180.00");
        offering("Massagem relaxante", "Sessao de massagem corporal", 60, "150.00");
        offering("Escova modelada", "Escova com finalizacao", 45, "80.00");

        log.info("Dados de demonstracao carregados");
    }

    private void client(String name, String email, String phone, String document, LocalDate birthDate) {
        Client client = new Client();
        client.setName(name);
        client.setEmail(email);
        client.setPhone(phone);
        client.setDocument(document);
        client.setBirthDate(birthDate);
        clients.save(client);
    }

    private void professional(String name, String email, String phone, String specialty) {
        Professional professional = new Professional();
        professional.setName(name);
        professional.setEmail(email);
        professional.setPhone(phone);
        professional.setSpecialty(specialty);
        professional.setActive(true);
        professionals.save(professional);
    }

    private void offering(String name, String description, int duration, String price) {
        Offering offering = new Offering();
        offering.setName(name);
        offering.setDescription(description);
        offering.setDurationMinutes(duration);
        offering.setPrice(new BigDecimal(price));
        offering.setActive(true);
        offerings.save(offering);
    }
}

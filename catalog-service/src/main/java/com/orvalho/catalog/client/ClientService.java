package com.orvalho.catalog.client;

import com.orvalho.catalog.shared.BusinessException;
import com.orvalho.catalog.shared.PageResponse;
import com.orvalho.catalog.shared.ResourceNotFoundException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@Transactional
public class ClientService {

    private static final String RESOURCE = "Cliente";

    private final ClientRepository repository;

    public ClientService(ClientRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public PageResponse<ClientResponse> list(String search, Pageable pageable) {
        String term = search == null ? "" : search.trim();
        return PageResponse.of(repository.search(term, pageable), ClientResponse::from);
    }

    @Transactional(readOnly = true)
    public ClientResponse findById(Long id) {
        return ClientResponse.from(getEntity(id));
    }

    public ClientResponse create(ClientRequest request) {
        String email = normalizeEmail(request.email());
        String document = normalizeDocument(request.document());
        if (repository.existsByEmailIgnoreCase(email)) {
            throw new BusinessException("email", "Ja existe um cliente com este e-mail");
        }
        if (document != null && repository.existsByDocument(document)) {
            throw new BusinessException("document", "Ja existe um cliente com este CPF");
        }
        Client client = new Client();
        apply(client, request, email, document);
        return ClientResponse.from(repository.save(client));
    }

    public ClientResponse update(Long id, ClientRequest request) {
        Client client = getEntity(id);
        String email = normalizeEmail(request.email());
        String document = normalizeDocument(request.document());
        if (repository.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw new BusinessException("email", "Ja existe um cliente com este e-mail");
        }
        if (document != null && repository.existsByDocumentAndIdNot(document, id)) {
            throw new BusinessException("document", "Ja existe um cliente com este CPF");
        }
        apply(client, request, email, document);
        return ClientResponse.from(repository.save(client));
    }

    public void delete(Long id) {
        repository.delete(getEntity(id));
    }

    private Client getEntity(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private void apply(Client client, ClientRequest request, String email, String document) {
        client.setName(request.name().trim());
        client.setEmail(email);
        client.setPhone(request.phone().trim());
        client.setDocument(document);
        client.setBirthDate(request.birthDate());
        client.setNotes(StringUtils.hasText(request.notes()) ? request.notes().trim() : null);
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase();
    }

    private String normalizeDocument(String document) {
        if (!StringUtils.hasText(document)) {
            return null;
        }
        String digits = document.replaceAll("\\D", "");
        return digits.substring(0, 3) + "." + digits.substring(3, 6) + "." + digits.substring(6, 9) + "-"
                + digits.substring(9);
    }
}

package com.orvalho.catalog.professional;

import com.orvalho.catalog.shared.BusinessException;
import com.orvalho.catalog.shared.PageResponse;
import com.orvalho.catalog.shared.ResourceNotFoundException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ProfessionalService {

    private static final String RESOURCE = "Profissional";

    private final ProfessionalRepository repository;

    public ProfessionalService(ProfessionalRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProfessionalResponse> list(String search, Boolean active, Pageable pageable) {
        String term = search == null ? "" : search.trim();
        return PageResponse.of(repository.search(term, active, pageable), ProfessionalResponse::from);
    }

    @Transactional(readOnly = true)
    public ProfessionalResponse findById(Long id) {
        return ProfessionalResponse.from(getEntity(id));
    }

    public ProfessionalResponse create(ProfessionalRequest request) {
        String email = request.email().trim().toLowerCase();
        if (repository.existsByEmailIgnoreCase(email)) {
            throw new BusinessException("email", "Ja existe um profissional com este e-mail");
        }
        Professional professional = new Professional();
        apply(professional, request, email);
        return ProfessionalResponse.from(repository.save(professional));
    }

    public ProfessionalResponse update(Long id, ProfessionalRequest request) {
        Professional professional = getEntity(id);
        String email = request.email().trim().toLowerCase();
        if (repository.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw new BusinessException("email", "Ja existe um profissional com este e-mail");
        }
        apply(professional, request, email);
        return ProfessionalResponse.from(repository.save(professional));
    }

    public void delete(Long id) {
        repository.delete(getEntity(id));
    }

    private Professional getEntity(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private void apply(Professional professional, ProfessionalRequest request, String email) {
        professional.setName(request.name().trim());
        professional.setEmail(email);
        professional.setPhone(request.phone().trim());
        professional.setSpecialty(request.specialty().trim());
        professional.setActive(request.active());
    }
}

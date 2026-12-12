package com.orvalho.catalog.offering;

import com.orvalho.catalog.shared.BusinessException;
import com.orvalho.catalog.shared.PageResponse;
import com.orvalho.catalog.shared.ResourceNotFoundException;
import java.math.RoundingMode;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@Transactional
public class OfferingService {

    private static final String RESOURCE = "Servico";

    private final OfferingRepository repository;

    public OfferingService(OfferingRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public PageResponse<OfferingResponse> list(String search, Boolean active, Pageable pageable) {
        String term = search == null ? "" : search.trim();
        return PageResponse.of(repository.search(term, active, pageable), OfferingResponse::from);
    }

    @Transactional(readOnly = true)
    public OfferingResponse findById(Long id) {
        return OfferingResponse.from(getEntity(id));
    }

    public OfferingResponse create(OfferingRequest request) {
        String name = request.name().trim();
        if (repository.existsByNameIgnoreCase(name)) {
            throw new BusinessException("name", "Ja existe um servico com este nome");
        }
        Offering offering = new Offering();
        apply(offering, request, name);
        return OfferingResponse.from(repository.save(offering));
    }

    public OfferingResponse update(Long id, OfferingRequest request) {
        Offering offering = getEntity(id);
        String name = request.name().trim();
        if (repository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new BusinessException("name", "Ja existe um servico com este nome");
        }
        apply(offering, request, name);
        return OfferingResponse.from(repository.save(offering));
    }

    public void delete(Long id) {
        repository.delete(getEntity(id));
    }

    private Offering getEntity(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private void apply(Offering offering, OfferingRequest request, String name) {
        offering.setName(name);
        offering.setDescription(StringUtils.hasText(request.description()) ? request.description().trim() : null);
        offering.setDurationMinutes(request.durationMinutes());
        offering.setPrice(request.price().setScale(2, RoundingMode.HALF_UP));
        offering.setActive(request.active());
    }
}

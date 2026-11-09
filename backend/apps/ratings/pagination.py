from rest_framework.pagination import LimitOffsetPagination


class RatingsPagination(LimitOffsetPagination):
    default_limit = 20
    max_limit = 50

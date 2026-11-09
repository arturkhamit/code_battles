from apps.battles.throttles import _FailOpenThrottle


class QueueJoinThrottle(_FailOpenThrottle):
    scope = "mm_join"


class QueueStatusThrottle(_FailOpenThrottle):
    scope = "mm_status"

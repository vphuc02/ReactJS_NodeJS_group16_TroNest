require('./env.config');

if (!process.env.JWT_SECRET) {
  throw new Error('Missing required environment variable JWT_SECRET');
}

module.exports = {
  JWT_SECRET: process.env.JWT_SECRET,
  PORT: process.env.PORT || 3000,
  ROLES: {
    ADMIN: 'ADMIN',
    LANDLORD: 'LANDLORD',
    CUSTOMER: 'CUSTOMER'
  },
  USER_STATUS: {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    ACTIVE: 'ACTIVE',
    INACTIVE: 'INACTIVE'
  },
  ROOM_STATUS: {
    DRAFT: 'DRAFT',
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED'
  },
  REVIEW_STATUS: {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED'
  },
  ROOMMATE_STATUS: {
    DRAFT: 'DRAFT',
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    CLOSED: 'CLOSED'
  },
  ROOMMATE_POST_TYPES: {
    HAVE_ROOM: 'HAVE_ROOM',
    FIND_TOGETHER: 'FIND_TOGETHER'
  },
  LIFESTYLE_ENUMS: {
    GENDER: ['male', 'female', 'other'],
    PREFERRED_GENDER: ['male', 'female', 'any'],
    OCCUPATION: ['student', 'worker', 'freelancer', 'other'],
    PREFERRED_OCCUPATION: ['student', 'worker', 'any'],
    SLEEP_SCHEDULE: ['early_bird', 'night_owl', 'flexible'],
    COOKING_HABIT: ['share_cooking', 'cook_separately', 'eat_out'],
    SMOKING: ['no', 'outside_only', 'yes'],
    DRINKING: ['no', 'occasionally', 'often'],
    PETS: ['no', 'ok_with_pets', 'has_pet'],
    CLEANLINESS: ['very_clean', 'normal', 'relaxed'],
    GUEST_POLICY: ['no_overnight', 'ask_first', 'free'],
    NOISE_LEVEL: ['quiet', 'moderate', 'lively']
  },
  LANDLORD_OWNER_TYPES: {
    INDIVIDUAL_OWNER: 'INDIVIDUAL_OWNER',
    SUBLESSOR: 'SUBLESSOR',
    AGENT: 'AGENT',
    COMPANY: 'COMPANY'
  },
  VERIFICATION_LEVELS: {
    BASIC: 0,
    IDENTITY: 1,
    PROPERTY: 2,
    ENTERPRISE: 3
  },
  VERIFICATION_DECISIONS: {
    UNSUBMITTED: 'UNSUBMITTED',
    AUTO_APPROVED: 'AUTO_APPROVED',
    MANUAL_REVIEW: 'MANUAL_REVIEW',
    HIGH_RISK: 'HIGH_RISK',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED'
  },
  VERIFICATION_QUOTAS: {
    0: 1,
    1: 5,
    2: 50,
    3: 200
  },
  AUTO_APPROVED_PROBATION_DAYS: 30,
  AUTO_APPROVED_PROBATION_MAX_ROOMS: 3,
  PROPERTY_DOC_TYPES: {
    RED_BOOK: 'RED_BOOK',
    SALE_CONTRACT: 'SALE_CONTRACT',
    AUTHORIZATION: 'AUTHORIZATION',
    SUBLEASE_CONTRACT: 'SUBLEASE_CONTRACT',
    UTILITY_BILL: 'UTILITY_BILL'
  },
  PROPERTY_PROOF_STATUS: {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED'
  },
  MODERATION_DECISIONS: {
    AUTO_APPROVED: 'AUTO_APPROVED',
    MANUAL_REVIEW: 'MANUAL_REVIEW',
    HIGH_RISK: 'HIGH_RISK',
    AUTO_REJECTED: 'AUTO_REJECTED'
  },
  ROOM_DEFAULTS: {
    province: '\u0048\u00e0 \u004e\u1ed9\u0069',
    district: '\u0043\u1ea7\u0075 \u0047\u0069\u1ea5\u0079',
    ward: '\u0044\u1ecb\u0063\u0068 \u0056\u1ecd\u006e\u0067 \u0048\u1eadu',
    thumbnail: '/client/assets/images/product-1.jpg',
    images: ['/client/assets/images/product-1.jpg'],
    electricityPrice: '3.800 \u0111/kWh',
    waterPrice: '30.000 \u0111/m\u00b3',
    servicePrice: '100.000 \u0111/th\u00e1ng'
  },
  ROOM_DISTRICTS: [
    '\u0043\u1ea7\u0075 \u0047\u0069\u1ea5\u0079',
    '\u0110\u1ed1\u006e\u0067 \u0110\u0061',
    '\u0048\u0061\u0069 \u0042\u00e0 \u0054\u0072\u01b0\u006e\u0067',
    '\u0054\u0068\u0061\u006e\u0068 \u0058\u0075\u00e2\u006e',
    '\u004e\u0061\u006d \u0054\u1eeb \u004c\u0069\u00eam',
    '\u0042\u1eaf\u0063 \u0054\u1eeb \u004c\u0069\u00eam',
    '\u0042\u0061 \u0110\u00ec\u006e\u0068',
    '\u0048\u006f\u00e0\u006e\u0067 \u004d\u0061\u0069'
  ]
};

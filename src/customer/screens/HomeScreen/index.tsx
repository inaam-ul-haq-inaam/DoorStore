import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, StatusBar, Image, TextInput, TouchableOpacity, Animated, Easing, Modal, StyleSheet, ScrollView, Dimensions, KeyboardAvoidingView, Platform, useWindowDimensions, Linking, Alert, ActivityIndicator } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useHomeController, Product } from './controller';
import { styles } from './styles';
import { ProductCard } from '../../../components/ProductCard';
import { colors } from '../../../theme/colors';
import { useAuth } from '../../../context/AuthContext';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { CustomerStackNavigationProp } from '../../../navigation/types';
import { useCart } from '../../../context/CartContext';
import { Avatar } from '../../../components/Avatar';
import { ScreenLoader } from '../../../components/ScreenLoader';
import { EmptyState } from '../../../components/EmptyState';
import { RatingModal } from '../../../components/RatingModal';
import { LocationAutocomplete } from '../../../components/LocationAutocomplete';

/**
 * Circle chip ki image — load fail ho to icon fallback (khaali circle nahi).
 */
const CircleImage: React.FC<{ uri?: string; fallbackIcon: string }> = ({ uri, fallbackIcon }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [uri]);
  if (!uri || failed) {
    return <Icon name={fallbackIcon} size={24} color={colors.primary} />;
  }
  return (
    <View style={{ width: '100%', height: '100%', borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <Image
        source={{ uri }}
        style={{ width: '100%', height: '100%', resizeMode: 'cover' }}
        onError={() => setFailed(true)}
      />
    </View>
  );
};

export const HomeScreen = () => {
  const { 
    products, 
    loading, 
    isStoreOpen, 
    selectedProduct, 
    userLocation,
    isLocationModalVisible,
    tempLocation,
    setTempLocation,
    setLocationModalVisible,
    handleSaveLocation,
    handleLocationSelect,
    handleAddToCart, 
    openProductDetails, 
    closeProductDetails, 
    categories,
    selectedCategoryId,
    selectCategory,
    selectedSubName,
    setSelectedSubName,
    activeSubs,
    activeCategory,
    searchQuery,
    setSearchQuery,
    unratedOrder,
    isRatingModalVisible,
    rating,
    setRating,
    reviewText,
    setReviewText,
    handleSubmitRating,
    handleSkipRating,
    ratingLoading,
    shopPhoneNumber,
    fetchingGpsLocation,
    handleUseGpsLocation,
    cityStores,
    isCityPickerVisible,
    savingCity,
    selectedCityId,
    handleSelectCity,
    openCityPicker,
    setCityPickerVisible,
  } = useHomeController();
  const { userProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { width: windowWidth } = useWindowDimensions();
  // Responsive grid: choti screen pe 3, tablet/wide pe 4-5 columns.
  const gridColumns = windowWidth >= 768 ? 5 : windowWidth >= 480 ? 4 : 3;
  const navigation = useNavigation<CustomerStackNavigationProp>();
  const { cartItems } = useCart();
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const cartIconRef = useRef<View>(null);
  const [cartPos, setCartPos] = useState({ x: 300, y: 50 });
  const [flyingItems, setFlyingItems] = useState<{ id: string, image: string, startPos: {x: number, y: number}, animatedValue: Animated.Value }[]>([]);

  // Product details sheet: image ke asli size ke mutabiq area —
  // choti image ke ird-gird extra khali space na dikhe.
  const [productImageSize, setProductImageSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    if (!selectedProduct?.image) {
      setProductImageSize(null);
      return;
    }
    let cancelled = false;
    Image.getSize(
      selectedProduct.image,
      (w, h) => { if (!cancelled) setProductImageSize({ width: w, height: h }); },
      () => { if (!cancelled) setProductImageSize(null); },
    );
    return () => { cancelled = true; };
  }, [selectedProduct?.id, selectedProduct?.image]);

  const maxImageWidth = Math.min(Dimensions.get('window').width - 96, 280);
  let productImageDisplay = { width: 170, height: 170 };
  if (productImageSize) {
    const ratio = productImageSize.width / productImageSize.height;
    let w = maxImageWidth;
    let h = w / ratio;
    if (h > 210) {
      h = 210;
      w = h * ratio;
    }
    productImageDisplay = { width: Math.round(w), height: Math.round(h) };
  }

  const onCartLayout = () => {
    cartIconRef.current?.measure((x, y, width, height, pageX, pageY) => {
      if (pageX && pageY) setCartPos({ x: pageX, y: pageY });
    });
  };

  const handleAddToCartWithAnimation = (product: Product, startPos: {x: number, y: number}) => {
    handleAddToCart(product);

    if (selectedProduct) {
      closeProductDetails();

    }

    const animatedValue = new Animated.Value(0);
    const newFlyingItem = {
      id: Date.now().toString() + Math.random(),
      image: product.image,
      startPos,
      animatedValue
    };

    setFlyingItems(prev => [...prev, newFlyingItem]);

    Animated.timing(animatedValue, {
      toValue: 1,
      duration: 700,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    }).start(() => {
      setFlyingItems(prev => prev.filter(item => item.id !== newFlyingItem.id));
    });
  };

  const openLocationModal = () => {
    setTempLocation(userLocation);
    setLocationModalVisible(true);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primaryDark} />

      <View style={[styles.headerContainer, { paddingTop: insets.top + 6 }]}>

        <View style={styles.headerTopRow}>
          <View style={styles.profileSection}>
            <Avatar name={userProfile?.full_name || 'Guest'} size="small" />
            <View style={styles.greetingContainer}>
              <Text style={styles.greetingText} numberOfLines={1}>
                {userProfile?.full_name ? `Hi, ${userProfile.full_name.split(' ')[0]}` : 'Hi, Guest'}
              </Text>
              <Text style={styles.greetingSubtitle} numberOfLines={1}>Door Store</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.cityButton} onPress={openCityPicker}>
            <Icon name="location" size={14} color={colors.surface} />
            <Text style={styles.cityButtonText} numberOfLines={1}>
              {cityStores.find((s) => s.id === selectedCityId)?.city || 'Select City'}
            </Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity style={styles.bellButton} onPress={() => navigation.navigate('CustomerChat')}>
              <Icon name="chatbubble-ellipses-outline" size={26} color={colors.surface} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.bellButton, { marginLeft: 12 }]}
              onPress={() => {
                if (!shopPhoneNumber) {
                  Alert.alert('Contact unavailable', 'Delivery store ka number abhi load nahi hua. Please try again.');
                  return;
                }
                Linking.openURL(`tel:${shopPhoneNumber}`);
              }}
            >
              <Icon name="call-outline" size={26} color={colors.surface} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.bellButton, { marginLeft: 16 }]}
              onPress={() => navigation.navigate('MainTabs', { screen: 'Cart' })}
            >
              <View ref={cartIconRef} onLayout={onCartLayout}>
                <Icon name="cart-outline" size={26} color={colors.surface} />
              </View>
              {cartCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>
                    {cartCount > 9 ? '9+' : cartCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBarContainer}>
            <Icon name="search-outline" size={20} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput 
              style={styles.searchInput}
              placeholder="Search vegetables, fruits..."
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Icon name="close-circle" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      <View style={{ paddingVertical: 6 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8, flexGrow: 1, justifyContent: 'space-evenly', gap: 16 }}>
          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            return (
              <TouchableOpacity 
                key={cat.id} 
                onPress={() => selectCategory(cat.id)}
                style={{ alignItems: 'center' }}
              >
                <View style={[
                  { 
                    width: 56, 
                    height: 56, 
                    borderRadius: 28, 
                    backgroundColor: '#F3F4F6',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 5,
                  },
                  isSelected ? { 
                    borderWidth: 2, 
                    borderColor: '#004d40', 
                    padding: 4 
                  } : { borderWidth: 0 }
                ]}>

                  <View style={{ width: '100%', height: '100%', borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                    <CircleImage
                      uri={cat.image_url}
                      fallbackIcon={cat.name === 'All' ? 'grid-outline' : 'image-outline'}
                    />
                  </View>
                </View>
                <Text numberOfLines={1} style={[
                  { color: colors.textMuted, fontSize: 11, fontWeight: '600', maxWidth: 72, textAlign: 'center' },
                  isSelected && { color: '#004d40', fontWeight: 'bold', textDecorationLine: 'underline' }
                ]}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {activeCategory?.name !== 'All' && activeSubs.length > 0 && (
        <View style={{ paddingVertical: 2 }}>
          <Text style={{ fontSize: 13, fontWeight: 'bold', color: colors.primaryDark, paddingHorizontal: 12, marginBottom: 4 }}>
            {activeCategory?.name}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8, gap: 14, paddingBottom: 4 }}>
            {[{ id: 'sub_all', name: 'All' }, ...activeSubs].map((sub) => {
              const isSelected = selectedSubName === sub.name;
              return (
                <TouchableOpacity
                  key={sub.id}
                  onPress={() => setSelectedSubName(sub.name)}
                  style={{ alignItems: 'center', maxWidth: 76 }}
                >
                  <View style={[
                    {
                      width: 56,
                      height: 56,
                      borderRadius: 28,
                      backgroundColor: '#F3F4F6',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 5,
                    },
                    isSelected ? { borderWidth: 2, borderColor: '#004d40', padding: 4 } : { borderWidth: 0 }
                  ]}>
                    <View style={{ width: '100%', height: '100%', borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                      <CircleImage
                        uri={sub.image_url}
                        fallbackIcon={sub.name === 'All' ? 'apps-outline' : 'image-outline'}
                      />
                    </View>
                  </View>
                  <Text numberOfLines={2} style={[
                    { color: colors.textMuted, fontSize: 10, fontWeight: '600', textAlign: 'center' },
                    isSelected && { color: '#004d40', fontWeight: 'bold' }
                  ]}>
                    {sub.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <Text style={styles.sectionTitle}>
        {searchQuery.trim()
          ? `Results for "${searchQuery}"`
          : activeCategory?.name === 'All'
            ? 'You might need'
            : activeSubs.length > 0
              ? (selectedSubName === 'All' ? `${activeCategory?.name} — All` : `${activeCategory?.name} › ${selectedSubName}`)
              : activeCategory?.name}
      </Text>

      {loading ? (
        <ScreenLoader />
      ) : (
        <View style={{ flex: 1 }}>
          <FlatList
            data={products}
            keyExtractor={item => item.id}
            numColumns={gridColumns}
            key={`product-grid-${gridColumns}`}
            contentContainerStyle={[styles.listContainer, { paddingBottom: tabBarHeight + insets.bottom + 16 }]}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <ProductCard 
                item={item} 
                onAdd={handleAddToCartWithAnimation} 
                onPress={openProductDetails}
                columns={gridColumns}
              />
            )}
            ListEmptyComponent={
              <EmptyState
                icon="search-outline"
                title="No products found"
                subtitle="Try a different name or category"
              />
            }
          />
        </View>
      )}

      <Modal visible={!!selectedProduct} transparent={true} animationType="slide">
        <View style={modalStyles.overlay}>

          <TouchableOpacity style={modalStyles.backdrop} onPress={closeProductDetails} activeOpacity={1} />

          <View style={modalStyles.sheet}>
            <View style={modalStyles.dragIndicator} />
            <TouchableOpacity style={{ position: 'absolute', top: 16, right: 16, zIndex: 10 }} onPress={closeProductDetails}>
              <Icon name="close-circle" size={32} color="#D1D5DB" />
            </TouchableOpacity>

            {selectedProduct && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={modalStyles.scrollContent}>

                <View style={[modalStyles.imageContainer, { width: productImageDisplay.width, height: productImageDisplay.height }]}>
                  <Image source={{ uri: selectedProduct.image }} style={modalStyles.image} />
                </View>

                <View style={modalStyles.headerRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={modalStyles.productName}>{selectedProduct.name}</Text>
                    {selectedProduct.rating && selectedProduct.rating > 0 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                        <Icon name="star" size={14} color="#FBBF24" />
                        <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#FBBF24', marginLeft: 4 }}>
                          {selectedProduct.rating.toFixed(1)} <Text style={{ color: colors.textMuted, fontWeight: 'normal' }}>({selectedProduct.rating_count} Reviews)</Text>
                        </Text>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                        <Icon name="star-outline" size={14} color={colors.textMuted} />
                        <Text style={{ fontSize: 12, color: colors.textMuted, marginLeft: 4 }}>
                          No reviews yet
                        </Text>
                      </View>
                    )}
                    <Text style={modalStyles.productWeight}>{selectedProduct.weight}</Text>
                  </View>
                  <Text style={modalStyles.productPrice}>Rs. {selectedProduct.price}</Text>
                </View>

                {selectedProduct.description ? (
                  <View style={modalStyles.descContainer}>
                    <Text style={modalStyles.descTitle}>About this product</Text>
                    <Text style={modalStyles.descText}>{selectedProduct.description}</Text>
                  </View>
                ) : null}

                <View style={{ height: 20 }} />

                <PrimaryButton 
                  title="Add to Cart" 
                  onPress={() => handleAddToCartWithAnimation(selectedProduct, { x: 150, y: 500 })} 
                />
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {flyingItems.map(item => {
        const translateX = item.animatedValue.interpolate({
          inputRange: [0, 1],
          outputRange: [item.startPos.x, cartPos.x - 10]
        });
        const translateY = item.animatedValue.interpolate({
          inputRange: [0, 1],
          outputRange: [item.startPos.y, cartPos.y - 10]
        });
        const scale = item.animatedValue.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, 1.2, 0.2]
        });
        const opacity = item.animatedValue.interpolate({
          inputRange: [0, 0.8, 1],
          outputRange: [1, 1, 0]
        });

        return (
          <Animated.Image 
            key={item.id}
            source={{ uri: item.image }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: 50,
              height: 50,
              transform: [
                { translateX },
                { translateY },
                { scale }
              ],
              opacity,
              zIndex: 9999
            }}
          />
        )
      })}

      <Modal visible={isLocationModalVisible} transparent={true} animationType="fade">
        <KeyboardAvoidingView
          style={modalStyles.centerOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={modalStyles.centerSheet}>
            <Text style={modalStyles.locationModalTitle}>Set Your Delivery Address</Text>
            <Text style={modalStyles.locationModalSub}>Search for an address or use GPS to auto-detect your location.</Text>

            <TouchableOpacity
              style={modalStyles.gpsButton}
              onPress={handleUseGpsLocation}
              disabled={fetchingGpsLocation}
            >
              {fetchingGpsLocation ? (
                <><Icon name="sync-outline" size={18} color={colors.primaryDark} /><Text style={modalStyles.gpsButtonText}>  Fetching location...</Text></>
              ) : (
                <><Icon name="locate-outline" size={18} color={colors.primaryDark} /><Text style={modalStyles.gpsButtonText}>  Use Current Location</Text></>
              )}
            </TouchableOpacity>

            <Text style={[modalStyles.locationModalSub, { textAlign: 'center', marginBottom: 8 }]}>— OR search address —</Text>

            <View style={modalStyles.autocompleteWrapper}>
              <LocationAutocomplete
                value={tempLocation}
                onLocationSelect={handleLocationSelect}
                onChangeText={setTempLocation}
                placeholder="e.g. House 123, Street 4, Islamabad"
              />
            </View>

            <View style={modalStyles.locationActionRow}>
              <TouchableOpacity onPress={() => setLocationModalVisible(false)} style={modalStyles.locationCancelBtn}>
                <Text style={modalStyles.locationCancelText}>Cancel</Text>
              </TouchableOpacity>
              <PrimaryButton title="Save" onPress={handleSaveLocation} style={{ flex: 1, paddingVertical: 12 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={isCityPickerVisible} transparent animationType="fade" onRequestClose={() => { if (selectedCityId) setCityPickerVisible(false); }}>
        <View style={modalStyles.centerOverlay}>
          <View style={modalStyles.centerSheet}>
            <Text style={modalStyles.locationModalTitle}>Select Your City</Text>
            <Text style={modalStyles.locationModalSub}>Admin ne jo cities add ki hain, unme se apna city chunein.</Text>
            {cityStores.length === 0 ? (
              <Text style={modalStyles.locationModalSub}>No cities available yet.</Text>
            ) : (
              cityStores.map((store) => {
                const selected = selectedCityId === store.id;
                return (
                  <TouchableOpacity
                    key={store.id}
                    style={[styles.cityOption, selected && styles.cityOptionSelected]}
                    disabled={savingCity}
                    onPress={() => handleSelectCity(store.id)}
                  >
                    <Text style={styles.cityOptionText}>{store.city || store.name}</Text>
                    <Text style={styles.cityOptionSub}>{store.id}</Text>
                    {savingCity && selected ? <ActivityIndicator size="small" color={colors.primaryDark} /> : null}
                  </TouchableOpacity>
                );
              })
            )}
            {selectedCityId ? (
              <TouchableOpacity style={modalStyles.locationCancelBtn} onPress={() => setCityPickerVisible(false)} disabled={savingCity}>
                <Text style={modalStyles.locationCancelText}>Close</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>

      {!isStoreOpen && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.95)', justifyContent: 'center', alignItems: 'center', zIndex: 999 }]}>
          <Icon name="storefront" size={80} color={colors.primaryDark} />
          <Text style={{ fontSize: 26, fontWeight: 'bold', color: colors.primaryDark, marginTop: 24, textAlign: 'center' }}>Shop is Closed</Text>
          <Text style={{ fontSize: 16, color: colors.textMuted, marginTop: 12, textAlign: 'center', paddingHorizontal: 40, lineHeight: 24 }}>
            We are currently not receiving new orders. Please check back later when we are online.
          </Text>
        </View>
      )}

      <RatingModal
        visible={isRatingModalVisible}
        orderId={unratedOrder?.id}
        rating={rating}
        setRating={setRating}
        reviewText={reviewText}
        setReviewText={setReviewText}
        onSubmit={handleSubmitRating}
        onCancel={handleSkipRating}
        cancelLabel="Not Now"
        loading={ratingLoading}
      />

    </View>
  );
};

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    minHeight: '60%',
    maxHeight: '90%',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },
  dragIndicator: {
    width: 40,
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 20,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  imageContainer: {
    // Width/height image ke asli aspect ke hisab se inline di jati hai —
    // area sirf image jitna hi hota hai.
    alignSelf: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  productName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: 4,
  },
  productWeight: {
    fontSize: 16,
    color: colors.textMuted,
    fontWeight: '600',
  },
  productPrice: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.primary,
  },
  descContainer: {
    backgroundColor: '#F8FAFC',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  descTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
  },
  descText: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
  },

  centerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  centerSheet: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 24,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  locationModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: 8,
  },
  locationModalSub: {
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 20,
  },
  // Keeps the autocomplete (and its absolutely positioned suggestion
  // dropdown) above the Save/Cancel row instead of being painted under it.
  autocompleteWrapper: {
    zIndex: 1000,
    elevation: 12,
    marginBottom: 24,
  },
  locationActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationCancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    marginRight: 12,
  },
  locationCancelText: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: 'bold',
  },
  gpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EBF4F0',
    borderWidth: 1.5,
    borderColor: colors.primaryDark,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
    width: '100%',
  },
  gpsButtonText: {
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: 14,
  },

});
